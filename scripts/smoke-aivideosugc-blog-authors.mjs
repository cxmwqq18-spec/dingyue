#!/usr/bin/env node
// AIVideosUGC blog author archive smoke — 2026-12-08.
//
// Read-only. Verifies the SSR output of /blog and every author archive it
// links to: the hub cap, the author directory, per-author article counts,
// canonical/robots metadata and the CollectionPage/Person JSON-LD.
//
//   node scripts/smoke-aivideosugc-blog-authors.mjs --base=http://127.0.0.1:3012/site/aidreamcapes
//   node scripts/smoke-aivideosugc-blog-authors.mjs --base=https://www.aivideosugc.com --expect-authors=8
import assert from "node:assert/strict";

function arg(name, fallback = "") {
  const prefix = `--${name}=`;
  const found = process.argv.find((value) => value.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const base = arg("base", "http://127.0.0.1:3012/site/aidreamcapes").replace(/\/+$/, "");
const expectAuthors = Number.parseInt(arg("expect-authors", "0"), 10);
const maxArticles = Number.parseInt(arg("max-articles", "50"), 10);

async function get(path) {
  const response = await fetch(`${base}${path}`, {
    headers: { "user-agent": "AIVideosUGC blog author smoke", accept: "text/html" },
    redirect: "manual"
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

const hub = await get("/blog");
check("/blog responds 200", () => assert.equal(hub.status, 200));
const hubCards = count(hub.html, /class="art"/g);
check(`/blog lists at most ${maxArticles} articles (found ${hubCards})`, () => {
  assert.ok(hubCards > 0, "no article cards rendered");
  assert.ok(hubCards <= maxArticles, `${hubCards} cards exceeds the hub cap`);
});
const authorHrefs = [...new Set([...hub.html.matchAll(/href="([^"]*\/blog\/author\/[^"]+)"/g)].map((match) => match[1]))];
check("/blog renders an author directory", () => {
  assert.ok(hub.html.includes("data-blog-author-directory"), "author directory block missing");
  assert.ok(authorHrefs.length > 0, "no author links found");
});
if (expectAuthors > 0) {
  check(`/blog links exactly ${expectAuthors} authors (found ${authorHrefs.length})`, () => assert.equal(authorHrefs.length, expectAuthors));
}

const authorPaths = new Set(authorHrefs.map((href) => href.replace(/^https?:\/\/[^/]+/, "").replace(/^\/site\/[^/]+/, "")));
let total = 0;
for (const path of authorPaths) {
  const page = await get(path);
  check(`${path} responds 200`, () => assert.equal(page.status, 200));
  const cards = count(page.html, /class="art"/g);
  total += cards;
  check(`${path} lists its articles (${cards})`, () => assert.ok(cards > 0, "author archive rendered no articles"));
  check(`${path} has one h1`, () => assert.equal(count(page.html, /<h1[\s>]/g), 1));
  const canonical = page.html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? "";
  check(`${path} canonical points at itself`, () => assert.ok(canonical.endsWith(path), `canonical was ${canonical}`));
  const robots = page.html.match(/<meta name="robots" content="([^"]+)"/)?.[1] ?? "";
  check(`${path} is indexable`, () => assert.ok(/index/.test(robots) && !/noindex/.test(robots), `robots was ${robots}`));
  check(`${path} carries Person + CollectionPage JSON-LD`, () => {
    const blocks = [...page.html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
    const types = new Set(blocks.flatMap((block) => {
      try {
        const parsed = JSON.parse(block);
        return (parsed["@graph"] ?? [parsed]).map((node) => node["@type"]);
      } catch {
        return [];
      }
    }));
    assert.ok(types.has("Person"), "Person node missing");
    assert.ok(types.has("CollectionPage"), "CollectionPage node missing");
  });
}

const unknown = await get("/blog/author/this-author-does-not-exist");
check("unknown author path returns 404", () => assert.equal(unknown.status, 404));

console.log(`\nauthors=${authorPaths.size} articles=${total} hubCards=${hubCards}`);
if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log("blog author archive smoke passed");
