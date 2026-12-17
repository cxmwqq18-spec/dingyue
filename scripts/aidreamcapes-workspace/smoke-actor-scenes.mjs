import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const root = process.cwd();
const workspace = path.join(root, "src/lib/aidreamcapes-workspace");
const nativeRequire = createRequire(path.join(root, "package.json"));
const cache = new Map();
const options = { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } };
function load(name) {
  if (cache.has(name)) return cache.get(name).exports;
  const filename = path.join(workspace, `${name}.ts`);
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), options).outputText;
  const fixtureModule = { exports: {} };
  cache.set(name, fixtureModule);
  const scopedRequire = (id) => {
    if (id.startsWith("./")) {
      const target = id.slice(2).replace(/\.ts$/, "").replace(/\.json$/, "");
      if (target === "actors") return JSON.parse(fs.readFileSync(path.join(workspace, "actors.json"), "utf8"));
      if (fs.existsSync(path.join(workspace, `${target}.ts`))) return load(target);
      return nativeRequire(id);
    }
    if (id === "server-only") return {};
    return nativeRequire(id);
  };
  new Function("require", "module", "exports", "__filename", "__dirname", output)(scopedRequire, fixtureModule, fixtureModule.exports, filename, path.dirname(filename));
  return fixtureModule.exports;
}
const assertCode = (fn, code) => {
  try { fn(); } catch (error) { assert.equal(error.code, code); return; }
  assert.fail(`expected ${code}`);
};

const looks = load("actor-looks");
const catalogs = load("catalogs");
const pipeline = load("pipeline");
const contracts = load("asset-contracts");
const features = load("features");
const directory = JSON.parse(fs.readFileSync(path.join(workspace, "actors.json"), "utf8"));

// Existing 53 actor IDs and single-scene defaults remain intact.
assert.equal(directory.count, 53);
assert.equal(directory.actors.length, 53);
for (const actor of directory.actors) {
  assert.equal(actor.scenes.length, 1, `${actor.actorId}: legacy catalog has one default scene`);
  assert.equal(actor.scenes[0].lookId, actor.actorId);
  assert.equal(actor.scenes[0].isDefault, true);
  assert.equal(actor.scenes[0].imageUrl, actor.imageUrl);
  assert.equal(actor.voice.voiceId, `mock:aidreamcapes:${actor.gender}:${actor.actorId}:v1`);
}

const base = {
  actorId: "a1", name: "Ari", imageUrl: "/ai-image-generation/actors/a1.webp", gender: "female", ageRange: "20s", identityPrompt: "identity",
  scene: "Indoor", style: "Indoor style", description: "Legacy description",
  voice: { voiceId: "mock:aidreamcapes:female:a1:v1", gender: "female", timbre: "warm", label: "Warm", vocalProfile: "A female voice with a warm clear tone", language: "en", languages: ["en"], refAudio: "/ai-actors/a1.mp3", speed: 1, pitch: 0 }
};
const legacy = looks.normalizeActor(base);
assert.equal(looks.actorLooks(legacy).length, 1);
assert.equal(looks.resolveActorLook(legacy)?.lookId, "a1");
assert.equal(looks.resolveActorLook(legacy, "missing"), undefined);
const multi = looks.normalizeActor({
  ...base,
  scenes: [
    { lookId: "sofa", label: "Living Room Sofa", scene: "Living Room", imageUrl: "/ai-image-generation/actors/a1-sofa.webp", isDefault: true, order: 0, style: "Sofa style", description: "Sofa description" },
    { lookId: "park", label: "Park Bench", scene: "Outdoor", imageUrl: "/ai-image-generation/actors/a1-park.webp", order: 1, style: "Park style", description: "Park description" }
  ]
});
assert.deepEqual(looks.actorLooks(multi).map((look) => look.lookId), ["sofa", "park"]);
assert.equal(multi.imageUrl, "/ai-image-generation/actors/a1-sofa.webp");
assert.equal(looks.resolveActorLook(multi, "park")?.scene, "Outdoor");
assert.equal(looks.resolveActorLookImage(multi, "park"), "/ai-image-generation/actors/a1-park.webp");
assert.equal(looks.resolveActorLookFallbackImage(multi, "park")?.includes("a1-park") || looks.resolveActorLookFallbackImage(multi, "park") === "/ai-image-generation/actors/a1-park.webp", true);
assert.equal(looks.isValidActorLookId("sofa"), true);
assert.equal(looks.isValidActorLookId("bad id"), false);
assert.equal(contracts.isBuiltinActorCatalogReference("/ai-image-generation/actors/a1-park.webp", "image", [multi]), true);
assert.equal(contracts.isBuiltinActorCatalogReference("/ai-image-generation/actors/other.webp", "image", [multi]), false);

const sceneId = "presenter_showcase";
const input = { images: {}, fields: { sellingPoints: "Show the product clearly." }, options: { duration: 15, aspect: "9:16", style: catalogs.sceneSchema(sceneId).styleDefault, language: "en", subtitle: false }, actorId: "a1" };
assert.equal(pipeline.validateTaskInput(sceneId, input, [multi], false).actorId, "a1");
assert.deepEqual(pipeline.referencePool(sceneId, input, [multi]).actor, ["/ai-image-generation/actors/a1-sofa.webp"]);
const selected = { ...input, actorLookId: "park" };
assert.equal(pipeline.validateTaskInput(sceneId, selected, [multi], false).actorLookId, "park");
assert.deepEqual(pipeline.referencePool(sceneId, selected, [multi]).actor, ["/ai-image-generation/actors/a1-park.webp"]);
assertCode(() => pipeline.validateTaskInput(sceneId, { ...input, actorLookId: "missing" }, [multi], false), "workspace_actor_look_invalid");
assertCode(() => pipeline.validateTaskInput(sceneId, { ...input, castActorIds: ["a1"], castActorLookIds: ["missing"] }, [multi], false), "workspace_actor_look_invalid");

const task = { sceneId, input: { ...input, actorLookId: "sofa" }, storyboard: { shots: [{ shotId: "shot-1", duration: 10 }] } };
const replacement = features.parseWorkspaceFeatureRequest(task, { feature: "actor_replacement", shotId: "shot-1", replacementActorId: "a2", replacementActorLookId: "a2-sofa" }, [multi, { ...multi, actorId: "a2", scenes: [{ ...multi.scenes[0], lookId: "a2-sofa", imageUrl: "/ai-image-generation/actors/a2-sofa.webp" }] }]);
assert.equal(replacement.replacementActorLookId, "a2-sofa");
assertCode(() => features.parseWorkspaceFeatureRequest(task, { feature: "actor_replacement", shotId: "shot-1", replacementActorId: "a2", replacementActorLookId: "missing" }, [multi, { ...multi, actorId: "a2" }]), "workspace_actor_look_invalid");
console.log("PASS: actor scene normalization, legacy fallback, look validation, reference pool, asset catalog references and actor replacement contracts.");
