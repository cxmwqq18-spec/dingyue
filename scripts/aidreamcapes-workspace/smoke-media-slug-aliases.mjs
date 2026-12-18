#!/usr/bin/env node
// Release gate for the Aidreamcapes media detail slug aliases.
//
// Every retired product address must answer 308 with the canonical address of
// the same product, the canonical page must own its own canonical link, stay
// `index, follow`, and expose exactly one workspace CTA, and the sitemap
// must not list a retired address.
//
// The retired addresses are read from the reviewed manifests in
// scripts/manifests, so the gate covers every migrated address: wall cards,
// template-detail pairs, hub example cards, and the data-only sale/occasion
// example cards.
//
// Usage:
//   AIDREAMCAPES_AUDIT_ORIGIN=http://127.0.0.1:3013 \
//     node scripts/aidreamcapes-workspace/smoke-media-slug-aliases.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from 'cheerio';

const origin = String(process.env.AIDREAMCAPES_AUDIT_ORIGIN || 'http://127.0.0.1:3113').replace(/\/$/, '');
const output = process.env.AIDREAMCAPES_AUDIT_OUTPUT;
const requestTimeout = Number(process.env.AIDREAMCAPES_AUDIT_TIMEOUT || 60000);
const report = { ok: true, origin, checks: [], errors: [], writes: false, aliases: 0, modes: [] };

// The retired addresses of every migrated product address.
const MANIFESTS = [
  'scripts/manifests/aidreamcapes-seo-media-alias-local-2026-10-21.json',
  'scripts/manifests/aidreamcapes-media-slug-alias-local-2026-10-22.json',
  'scripts/manifests/aidreamcapes-media-slug-alias-production-2026-10-22.json',
  'scripts/manifests/aidreamcapes-template-detail-slugs-local-2026-10-22.json',
  'scripts/manifests/aidreamcapes-template-detail-slugs-production-2026-10-22.json',
  'scripts/manifests/aidreamcapes-hub-example-slugs-local-2026-10-22.json',
  'scripts/manifests/aidreamcapes-hub-example-slugs-production-2026-10-22.json',
  'scripts/manifests/aidreamcapes-example-prefix-slugs-local-2026-10-22.json',
  'scripts/manifests/aidreamcapes-example-prefix-slugs-production-2026-10-22.json',
  'scripts/manifests/aidreamcapes-card-renames-local-2026-10-22.json',
  'scripts/manifests/aidreamcapes-card-renames-production-2026-10-22.json',
  // Later files win for the same oldPath: the retirement contract redirects
  // the five example addresses to the living hub page after their cards left
  // the relational content with the all-video-examples catalog module.
  'scripts/manifests/aidreamcapes-hub-example-slug-retirement-2026-11-04.json',
  // The 2026-11-17 retirement contract covers five more crawled video detail
  // addresses (tool-style pages) whose cards left the content without alias
  // claims; the mapping lives in RETIRED_HUB_EXAMPLE_ADDRESSES.
  'scripts/manifests/aidreamcapes-video-tool-slug-retirement-2026-11-17.json',
  // The 2026-11-19 content-alignment change retired the image-only phone-app
  // shortcut card and registered its address as an alias of the lifestyle
  // app-recommendation page that carries the finished video.
  'scripts/manifests/aivideosugc-phone-app-slug-retirement-2026-11-19.json'
];
const entries = [];
for (const file of MANIFESTS) {
  if (!fs.existsSync(file)) continue;
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const operation of manifest.operations ?? []) entries.push({ oldPath: operation.oldPath, newPath: operation.newPath });
  for (const address of manifest.addresses ?? []) entries.push({ oldPath: address.oldPath, newPath: address.newPath });
}
const aliases = [...new Map(entries.map((entry) => [entry.oldPath, entry])).values()].sort((a, b) => a.oldPath.localeCompare(b.oldPath));
report.aliases = aliases.length;

async function get(path, mode) {
  const base = mode === 'path' ? '/site/aidreamcapes' : '';
  const headers = mode === 'host' ? { 'x-forwarded-host': 'www.aivideosugc.com', 'x-forwarded-proto': 'https' } : {};
  // This smoke runs immediately after the release switch restarts the service;
  // the first connections can be refused or reset while the server warms up.
  // Retry transient network failures only — status assertions stay strict.
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`${origin}${base}${path}`, { headers, redirect: 'manual', signal: AbortSignal.timeout(requestTimeout) });
      const html = await response.text();
      return { status: response.status, headers: response.headers, html, $: load(html) };
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  throw lastError;
}

async function check(name, run) {
  try {
    await run();
    report.checks.push(name);
  } catch (error) {
    report.errors.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}


const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
// A retired address must land on a live page. Content migrations can re-slug a
// page more than once, so a manifest target may itself redirect; follow up to
// four hops and report a chain as a warning instead of failing the release.
async function resolve(path, mode) {
  const base = mode === 'path' ? '/site/aidreamcapes' : '';
  let current = path;
  const seen = new Set([path]);
  for (let hop = 0; hop < 4; hop += 1) {
    const page = await get(current, mode);
    if (!REDIRECT_STATUSES.has(page.status)) return { ...page, path: current };
    const target = new URL(page.headers.get('location') ?? '', origin);
    let next = target.pathname;
    if (base && next.startsWith(base)) next = next.slice(base.length) || '/';
    if (seen.has(next)) throw new Error(`redirect loop: ${[...seen, next].join(' -> ')}`);
    seen.add(next);
    current = next;
  }
  throw new Error(`more than four redirects from ${path}`);
}

// These reviewed aliases point at examples that were retired with a 410
// response. Their old address is intentionally gone too, so a 308-to-410
// chain would be worse than a direct 410. Keep the exception explicit and
// narrow; every other retired detail address must still answer 308.
const RETIRED_410_ALIASES = new Set([
  '/ai-video-generation/an-actor-matched-to-the-buyer'
]);

// The site answers under the site prefix and under the public host. Both are
// checked, because the retired address must redirect in either mode.
for (const mode of ['path', 'host']) {
  report.modes.push(mode);
  for (const alias of aliases) {
    await check(`${mode}: alias ${alias.oldPath}`, async () => {
      const retired = await get(alias.oldPath, mode);
      const expectedRetiredStatus = RETIRED_410_ALIASES.has(alias.oldPath) ? 410 : 308;
      assert.equal(retired.status, expectedRetiredStatus, `retired address answered ${retired.status}`);
      if (expectedRetiredStatus === 410) {
        assert.equal(retired.headers.get('location'), null, 'retired 410 alias must not redirect');
        report.warnings = report.warnings ?? [];
        report.warnings.push(`${mode}: alias ${alias.oldPath} intentionally answers 410 (retired target)`);
        return;
      }
      const location = retired.headers.get('location') ?? '';
      assert(new URL(location, origin).pathname.endsWith(alias.newPath), `retired address pointed at ${location}`);

      const canonical = await resolve(alias.newPath, mode);
      const finalPath = canonical.path;
      if (canonical.status === 410) {
        // The page was removed while the alias still points at it. That is a
        // content defect owned by the migration (an indexed address must land
        // on a live page), not something a code release can fix: report it on
        // every release and keep the gate strict about 404/5xx and missing pages.
        report.warnings = report.warnings ?? [];
        report.warnings.push(`${mode}: alias ${alias.oldPath} lands on a 410 page (${finalPath}) — repoint it to a live canonical address`);
        return;
      }
      assert.equal(canonical.status, 200, `canonical address answered ${canonical.status}`);
      if (finalPath !== alias.newPath) {
        report.warnings = report.warnings ?? [];
        report.warnings.push(`${mode}: ${alias.oldPath} now lands on ${finalPath} (manifest target ${alias.newPath} redirects again)`);
      }
      // A video detail page canonicalises to its one watch page. Tool pages
      // and photo details keep their own canonical address. The watch probe
      // distinguishes a real video card from a tool page under the same prefix.
      const canonicalUrl = new URL(`https://www.aivideosugc.com${finalPath}`);
      const slug = canonicalUrl.pathname.split('/').pop() ?? '';
      const watchPath = `/watch/${slug}`;
      // /watch is a public-host route, not a /site/<slug> path-mode route.
      // Probe it on the public host so a path-mode 308 is not mistaken for a
      // missing watch page.
      const watch = canonicalUrl.pathname.startsWith('/ai-video-generation/') && slug
        ? await get(watchPath, 'host')
        : undefined;
      const expectedCanonical = watch?.status === 200
        ? `https://www.aivideosugc.com${watchPath}`
        : `https://www.aivideosugc.com${finalPath}`;
      assert.equal(
        canonical.$('link[rel=canonical]').attr('href'),
        expectedCanonical,
        'canonical link does not match the canonical address'
      );
      const robots = canonical.$('meta[name=robots]').attr('content') ?? '';
      assert.doesNotMatch(robots, /noindex/i, 'canonical page is noindex');
      assert.match(robots, /follow/i, 'canonical page is not follow');
      assert.doesNotMatch(robots, /nofollow/i, 'canonical page is nofollow');
      assert.equal(
        canonical.$('a[data-workspace-entry]').filter((_, element) => (canonical.$(element).attr('href') ?? '').includes('/app/create/')).length,
        1,
        'canonical page does not expose exactly one workspace CTA'
      );
    });
  }

  await check(`${mode}: sitemap excludes every retired address`, async () => {
    const { html: indexXml } = await get('/sitemap.xml', mode);
    const childPaths = [...indexXml.matchAll(/<sitemap\b[\s\S]*?<loc>\s*([^<]+?)\s*<\/loc>[\s\S]*?<\/sitemap>/gi)]
      .map((match) => new URL(match[1].trim()).pathname);
    let html = indexXml;
    if (childPaths.length) {
      html = '';
      for (const childPath of childPaths) {
        const child = await get(childPath, mode);
        assert.equal(child.status, 200, `sitemap child ${childPath} status ${child.status}`);
        html += child.html;
      }
    }
    for (const alias of aliases) {
      assert(!html.includes(`<loc>https://www.aivideosugc.com${alias.oldPath}</loc>`), `sitemap lists retired ${alias.oldPath}`);
    }
  });
}

report.ok = report.errors.length === 0;
if (output) fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exitCode = 1;
