import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

// The formula module is intentionally import-free TypeScript, so the same
// transpile-only loader used by scripts/aidreamcapes-workspace/smoke-static-routes.mjs
// works here without a TS runtime.
const source = path.join(process.cwd(), "src/lib/aidreamcapes-workspace");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "price-formula-"));
const require = createRequire(path.join(temp, "entry.cjs"));
const transpile = (name) => ts.transpileModule(fs.readFileSync(path.join(source, `${name}.ts`), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const compile = (name, localRequire = require) => {
  const sandbox = { exports: {} };
  new Function("require", "module", "exports", transpile(name))(localRequire, sandbox, sandbox.exports);
  return sandbox.exports;
};
const formula = compile("price-formula");

const { computeDefaultCredits, computeDurationTiers, describePriceFormula, resolutionMultiplier } = formula;

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

try {
  // --- Reference example: 15s 1080p ---------------------------------------
  // 0.08 USD/s x 15s x 1.8 (1080p) x 20 credits/USD x 1.45 margin = 62.64 -> 63
  check("15s 1080p at 0.08 USD/s = 63 credits", () => {
    const credits = computeDefaultCredits({
      kind: "video",
      upstreamCostUsd: 0.08,
      durationSeconds: 15,
      resolution: "1080p"
    });
    assert.equal(credits, 63);
  });

  // --- Duration scaling ----------------------------------------------------
  check("30s doubles the 15s price (126 vs 63)", () => {
    const fifteen = computeDefaultCredits({
      kind: "video", upstreamCostUsd: 0.08, durationSeconds: 15, resolution: "1080p"
    });
    const thirty = computeDefaultCredits({
      kind: "video", upstreamCostUsd: 0.08, durationSeconds: 30, resolution: "1080p"
    });
    assert.equal(thirty, 126);
    assert.equal(thirty, fifteen * 2);
  });

  // --- Native audio --------------------------------------------------------
  // 0.08 x 15 x 1.35 (720p) x 20 x 1.45 = 46.98 -> 47; x1.1 audio -> 51.678 -> 52
  check("native audio adds about 10% (47 -> 52)", () => {
    const silent = computeDefaultCredits({
      kind: "video", upstreamCostUsd: 0.08, durationSeconds: 15, resolution: "720p", nativeAudio: false
    });
    const spoken = computeDefaultCredits({
      kind: "video", upstreamCostUsd: 0.08, durationSeconds: 15, resolution: "720p", nativeAudio: true
    });
    assert.equal(silent, 47);
    assert.equal(spoken, 52);
    const ratio = spoken / silent;
    assert.ok(ratio >= 1.08 && ratio <= 1.12, `audio ratio ${ratio}`);
  });

  // --- Reference surcharge -------------------------------------------------
  // 0.10 x 15 x 1.35 x 20 x 1.45 = 58.725 -> 59 with no extra references.
  check("extra references add at most 20%", () => {
    const base = { kind: "video", upstreamCostUsd: 0.1, durationSeconds: 15, resolution: "720p" };
    const none = computeDefaultCredits(base);
    const one = computeDefaultCredits({ ...base, referenceImages: 1 });
    const two = computeDefaultCredits({ ...base, referenceImages: 2 });
    const capped = computeDefaultCredits({ ...base, referenceImages: 12, videoReferences: 8 });
    assert.equal(none, 59);
    assert.equal(one, 59, "one reference is free");
    assert.equal(two, 60, "2% surcharge on the second reference");
    // 58.725 x 1.2 = 70.47 -> 71; the cap must stop further growth.
    assert.equal(capped, 71);
    assert.ok(capped <= Math.ceil(58.725 * 1.2), "surcharge never exceeds 20%");
    const more = computeDefaultCredits({ ...base, referenceImages: 12, videoReferences: 8, audioReferences: 8 });
    assert.equal(more, capped, "audio references do not add a surcharge");
  });

  // --- Missing / invalid inputs degrade to the minimum --------------------
  check("missing inputs fall back to the 5 credit minimum", () => {
    const cases = [
      { kind: "video" },
      { kind: "video", upstreamCostUsd: 0.08 },
      { kind: "video", durationSeconds: 15 },
      { kind: "video", upstreamCostUsd: null, durationSeconds: null, resolution: null },
      { kind: "image" },
      { kind: "image", upstreamCostUsd: Number.NaN },
      { kind: "image", upstreamCostUsd: -3 },
      { kind: "video", upstreamCostUsd: -0.08, durationSeconds: 15 },
      { kind: "unknown" }
    ];
    for (const input of cases) assert.equal(computeDefaultCredits(input), 5, JSON.stringify(input));
    assert.equal(computeDefaultCredits({ kind: "video" }, { minimumCredits: 9 }), 9);
  });

  // --- Rounding ------------------------------------------------------------
  check("rounding rounds up to the configured step", () => {
    const input = { kind: "video", upstreamCostUsd: 0.08, durationSeconds: 15, resolution: "720p" };
    assert.equal(computeDefaultCredits(input), 47);
    const five = computeDefaultCredits(input, { rounding: 5 });
    assert.equal(five, 50);
    assert.equal(five % 5, 0);
    const ten = computeDefaultCredits(input, { rounding: 10 });
    assert.equal(ten, 50);
    assert.equal(ten % 10, 0);
    // The minimum is applied first, then rounded up to the step.
    assert.equal(computeDefaultCredits({ kind: "video" }, { minimumCredits: 12, rounding: 10 }), 20);
    assert.equal(computeDefaultCredits({ kind: "video" }, { minimumCredits: 12 }), 12);
  });

  // --- Image pricing -------------------------------------------------------
  check("image pricing uses the per-image upstream cost", () => {
    // 0.5 x 1.02 (2 refs) x 20 x 1.45 = 14.79 -> 15
    const priced = computeDefaultCredits({
      kind: "image", upstreamCostUsd: 0.5, referenceImages: 2
    });
    assert.equal(priced, 15);
    // 0.04 x 1.02 x 20 x 1.45 = 1.1832 -> clamped to 5
    assert.equal(computeDefaultCredits({ kind: "image", upstreamCostUsd: 0.04, referenceImages: 2 }), 5);
  });

  // --- Resolution multipliers ---------------------------------------------
  check("resolution multipliers follow the documented tiers", () => {
    assert.equal(resolutionMultiplier("480p"), 1);
    assert.equal(resolutionMultiplier("720p"), 1.35);
    assert.equal(resolutionMultiplier("1080p"), 1.8);
    assert.equal(resolutionMultiplier("4K"), 3.2);
    assert.equal(resolutionMultiplier("2160p"), 3.2, "UHD alias resolves to the 4k tier");
    assert.equal(resolutionMultiplier("weird"), 1, "unknown tiers stay neutral");
    assert.equal(resolutionMultiplier(null), 1);
    // Higher resolution never prices lower.
    const base = { kind: "video", upstreamCostUsd: 0.08, durationSeconds: 15 };
    assert.ok(
      computeDefaultCredits({ ...base, resolution: "4k" })
        > computeDefaultCredits({ ...base, resolution: "1080p" })
    );
  });

  // --- Duration tier table -------------------------------------------------
  check("computeDurationTiers keys match the input durations", () => {
    const durations = [15, 30, 45];
    const tiers = computeDurationTiers(
      { upstreamCostPerSecondUsd: 0.08, resolution: "1080p" },
      durations
    );
    assert.deepEqual(Object.keys(tiers).sort(), ["15", "30", "45"]);
    assert.deepEqual(Object.values(tiers), [63, 126, 188]);
    for (const duration of durations) {
      assert.equal(
        tiers[String(duration)],
        computeDefaultCredits({ kind: "video", upstreamCostUsd: 0.08, durationSeconds: duration, resolution: "1080p" }),
        `tier ${duration}`
      );
    }
    // Native audio and legacy ordering behave the same in the table.
    const spoken = computeDurationTiers(
      { upstreamCostPerSecondUsd: 0.08, resolution: "720p", nativeAudio: true },
      [15, 30]
    );
    assert.deepEqual(Object.keys(spoken), ["15", "30"]);
    assert.ok(spoken["30"] > spoken["15"]);
    // Empty / invalid durations never invent tiers.
    assert.deepEqual(computeDurationTiers({ upstreamCostPerSecondUsd: 0.08 }, []), {});
  });

  // --- No NaN / negative outputs ------------------------------------------
  check("no output is ever NaN, Infinity or negative", () => {
    const inputs = [
      { kind: "video" },
      { kind: "image" },
      { kind: "video", upstreamCostUsd: Number.POSITIVE_INFINITY, durationSeconds: 15 },
      { kind: "video", upstreamCostUsd: Number.NaN, durationSeconds: 30, resolution: "4k" },
      { kind: "video", upstreamCostUsd: 0.08, durationSeconds: Number.NaN },
      { kind: "video", upstreamCostUsd: 0.08, durationSeconds: -30 },
      { kind: "video", upstreamCostUsd: 0.08, durationSeconds: 15, referenceImages: -5, videoReferences: -5 },
      { kind: "image", upstreamCostUsd: Number.POSITIVE_INFINITY },
      { kind: "image", upstreamCostUsd: 0.5, referenceImages: 1e9, videoReferences: 1e9 },
      { kind: "video", upstreamCostUsd: 1e12, durationSeconds: 60, resolution: "4k" }
    ];
    const optionsList = [undefined, { minimumCredits: 0 }, { rounding: 5 }, { margin: 0 }, { creditsPerUsd: 1 }];
    for (const input of inputs) {
      for (const options of optionsList) {
        const credits = computeDefaultCredits(input, options);
        assert.ok(Number.isFinite(credits), `finite for ${JSON.stringify(input)} ${JSON.stringify(options)}`);
        assert.ok(credits >= 0, `non-negative for ${JSON.stringify(input)}`);
        assert.ok(Number.isInteger(credits), `integer for ${JSON.stringify(input)}`);
      }
    }
  });

  // --- Description ---------------------------------------------------------
  check("describePriceFormula explains the configured constants", () => {
    const text = describePriceFormula();
    assert.equal(typeof text, "string");
    for (const fragment of ["credits", "20", "0.45", "0.02", "0.2", "1.1", "1080p"]) {
      assert.ok(text.includes(fragment), `description mentions ${fragment}`);
    }
    const custom = describePriceFormula({ creditsPerUsd: 12, margin: 0.2, minimumCredits: 10, rounding: 5 });
    assert.ok(custom.includes("12"));
    assert.ok(custom.includes("0.2"));
    assert.ok(custom.includes("10"));
    assert.ok(custom.includes("5"));
  });

  console.log(`\nPrice formula smoke passed: ${passed} checks.`);
} catch (error) {
  console.error("\nPrice formula smoke failed.");
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
