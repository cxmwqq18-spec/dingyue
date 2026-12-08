#!/usr/bin/env node
// AIVideosUGC homepage/non-watch video SSR smoke — 2026-12-08.
//
// Read-only. Guards the playback split:
//   - the homepage autoplays on view, so its SSR carries posters only:
//     no <video> and no play control at all;
//   - a non-home listing keeps the poster and one play control per card,
//     still with no <video> in the SSR document.
//
//   node scripts/smoke-aivideosugc-home-video-ssr.mjs
//   node scripts/smoke-aivideosugc-home-video-ssr.mjs --base=https://www.aivideosugc.com
import assert from "node:assert/strict";

function arg(name, fallback = "") {
  const prefix = `--${name}=`;
  const found = process.argv.find((value) => value.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const base = arg("base", "http://127.0.0.1:3002/site/aidreamcapes").replace(/\/+$/, "");
const listingPath = arg("listing", "/templates");

async function get(path) {
  const response = await fetch(`${base}${path}`, {
    headers: { "user-agent": "AIVideosUGC home video SSR smoke", accept: "text/html" },
    redirect: "follow"
  });
  return { status: response.status, html: await response.text() };
}

function count(html, pattern) {
  return (html.match(pattern) ?? []).length;
}

const failures = [];
function check(label, fn) {
  try {
    fn();
    console.log(`ok   ${label}`);
  } catch (error) {
    failures.push(`${label}: ${error.message}`);
    console.log(`FAIL ${label}: ${error.message}`);
  }
}

const home = await get("");
check("homepage responds 200", () => assert.equal(home.status, 200));
check("homepage renders media slots", () => assert.ok(count(home.html, /v-preview-box/g) > 0, "no poster slots found"));
check("homepage SSR carries no <video>", () => assert.equal(count(home.html, /<video\b/g), 0));
check("homepage SSR carries no play control", () => assert.equal(count(home.html, /data-adc2-play-control/g), 0));

const listing = await get(listingPath);
check(`${listingPath} responds 200`, () => assert.equal(listing.status, 200));
check(`${listingPath} keeps one play control per preview`, () => {
  const slots = count(listing.html, /v-preview-box/g);
  const controls = count(listing.html, /data-adc2-play-control/g);
  assert.ok(slots > 0, "no poster slots found");
  assert.equal(controls, slots, `${controls} controls for ${slots} slots`);
});
check(`${listingPath} SSR carries no <video>`, () => assert.equal(count(listing.html, /<video\b/g), 0));

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log(`\nhome video SSR smoke passed: ${base} (home autoplay chrome-free, ${listingPath} click-to-play)`);
