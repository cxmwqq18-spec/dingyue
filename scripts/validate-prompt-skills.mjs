#!/usr/bin/env node
/**
 * Validate SkillPack v1 files under docs/skills/packs/.
 *
 * Read-only by default: parses every manifest entry, checks format, length,
 * required sections, required disciplines, banned tokens and the sha256 that
 * the import script relies on for idempotency.
 *
 *   node scripts/validate-prompt-skills.mjs
 *   node scripts/validate-prompt-skills.mjs --json
 *   node scripts/validate-prompt-skills.mjs --write-hashes   # rewrite manifest sha256
 *
 * Exit code 1 when any skill fails. `--write-hashes` only writes when every
 * other check passed, so a broken pack never gets a "valid" hash.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const PACK_DIR = path.join('docs', 'skills', 'packs');
const MANIFEST_PATH = path.join(PACK_DIR, 'manifest.json');
const MIN_CHARS = 200;
const MAX_CHARS = 60_000;
const MIN_TITLE = 2;
const MAX_TITLE = 40;

const REQUIRED_SECTIONS = ['一、', '二、', '三、', '四、', '五、', '六、'];
const REQUIRED_PHRASES = ['素材诚实', '卖点不扩大', '结构不输出'];
const BANNED_TOKENS = [
  'get_preset_instructions',
  'prompt.ref',
  'sandbox_exec',
  'seedance_',
  'gpt_image_',
  'nano_banana',
  'seedream_',
  'credits'
];
const VALID_VIDEO_TYPES = new Set([
  'general',
  'product_ad',
  'tiktok_ad',
  'ugc_review',
  'social_reels',
  'cinematic_launch',
  'how_to_demo'
]);

const args = new Set(process.argv.slice(2));
const asJson = args.has('--json');
const writeHashes = args.has('--write-hashes');

function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!match) return { data: {}, body: text, error: 'missing frontmatter block' };
  const data = {};
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const index = line.indexOf(':');
    if (index <= 0) return { data: {}, body: text, error: `malformed frontmatter line: ${line}` };
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if (value.startsWith('[') && value.endsWith(']')) {
      value = value.slice(1, -1).split(',').map((item) => item.trim()).filter(Boolean);
    }
    data[key] = value;
  }
  return { data, body: text.slice(match[0].length), error: null };
}

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function sectionHeadings(body) {
  return Array.from(body.matchAll(/^##\s+(.+)$/gm), (match) => match[1].trim());
}

const problems = [];
const rows = [];

let manifest;
try {
  manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf8'));
} catch (error) {
  console.error(`Cannot read manifest: ${error.message}`);
  process.exit(1);
}

const entries = Array.isArray(manifest.skills) ? manifest.skills : [];
if (!entries.length) {
  console.error('Manifest has no skills.');
  process.exit(1);
}

const seenSlugs = new Set();
const manifestFiles = new Set();

for (const entry of entries) {
  const label = entry.slug || entry.file || '(unknown)';
  const fileProblems = [];
  const filePath = path.join(PACK_DIR, entry.file || '');

  let text;
  try {
    text = await fs.readFile(filePath, 'utf8');
  } catch {
    problems.push(`${label}: file not found at ${filePath}`);
    rows.push({ slug: label, chars: 0, ok: false, problems: 1 });
    continue;
  }
  manifestFiles.add(entry.file);

  const front = parseFrontmatter(text);
  if (front.error) fileProblems.push(front.error);
  const data = front.data;

  for (const key of ['name', 'title', 'slug', 'summary', 'version']) {
    if (!data[key]) fileProblems.push(`frontmatter missing ${key}`);
  }
  if (data.name && data.slug && data.name !== data.slug) fileProblems.push(`name (${data.name}) must equal slug (${data.slug})`);
  if (entry.slug && data.slug && data.slug !== entry.slug) fileProblems.push(`manifest slug ${entry.slug} != frontmatter slug ${data.slug}`);
  if (entry.version && data.version && data.version !== entry.version) fileProblems.push(`manifest version ${entry.version} != frontmatter version ${data.version}`);
  if (data.slug && !/^[a-z0-9][a-z0-9-]{1,63}$/.test(data.slug)) fileProblems.push(`slug format invalid: ${data.slug}`);
  if (data.version && !/^[a-z0-9-]+-\d{4}-\d{2}-\d{2}-v\d+$/.test(data.version)) fileProblems.push(`version format invalid: ${data.version}`);
  if (data.title) {
    const titleLength = [...data.title].length;
    if (titleLength < MIN_TITLE || titleLength > MAX_TITLE) fileProblems.push(`title length ${titleLength} outside ${MIN_TITLE}-${MAX_TITLE}`);
  }
  if (seenSlugs.has(entry.slug)) fileProblems.push(`duplicate slug in manifest: ${entry.slug}`);
  seenSlugs.add(entry.slug);

  if (Array.isArray(data.appliesTo)) {
    for (const id of data.appliesTo) {
      if (!VALID_VIDEO_TYPES.has(id)) fileProblems.push(`appliesTo has unknown video type: ${id}`);
    }
  }

  const charCount = [...text].length;
  if (charCount < MIN_CHARS || charCount > MAX_CHARS) fileProblems.push(`length ${charCount} outside ${MIN_CHARS}-${MAX_CHARS}`);

  const headings = sectionHeadings(front.body);
  for (const section of REQUIRED_SECTIONS) {
    if (!headings.some((heading) => heading.startsWith(section))) fileProblems.push(`missing section 第${section}`);
  }
  for (const phrase of REQUIRED_PHRASES) {
    if (!text.includes(phrase)) fileProblems.push(`missing required discipline phrase: ${phrase}`);
  }
  for (const token of BANNED_TOKENS) {
    if (text.includes(token)) fileProblems.push(`banned token present: ${token}`);
  }

  const hash = sha256(text);
  const hashMatches = entry.sha256 && entry.sha256 === hash;
  if (!writeHashes && !hashMatches) {
    fileProblems.push(entry.sha256 ? 'sha256 mismatch (content changed; rerun with --write-hashes)' : 'sha256 missing (run with --write-hashes)');
  }

  if (fileProblems.length) {
    for (const problem of fileProblems) problems.push(`${label}: ${problem}`);
    rows.push({ slug: label, chars: charCount, ok: false, problems: fileProblems.length, hash, version: data.version || '' });
  } else {
    rows.push({ slug: label, chars: charCount, ok: true, problems: 0, hash, version: data.version || '' });
  }
  entry.__computedHash = hash;
}

// Every .md in the pack dir except README.md must be listed in the manifest.
const dirEntries = await fs.readdir(PACK_DIR);
for (const name of dirEntries) {
  if (!name.endsWith('.md') || name === 'README.md') continue;
  if (!manifestFiles.has(name)) problems.push(`${name}: file exists but is not listed in manifest.json`);
}

const failed = rows.filter((row) => !row.ok).length;

if (writeHashes && !problems.length) {
  for (const entry of entries) {
    if (entry.__computedHash) entry.sha256 = entry.__computedHash;
    delete entry.__computedHash;
  }
  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
}

const result = {
  ok: problems.length === 0,
  packDir: PACK_DIR,
  manifestVersion: manifest.packVersion || null,
  siteId: manifest.siteId || null,
  skillCount: entries.length,
  failed,
  totalChars: rows.reduce((sum, row) => sum + row.chars, 0),
  hashesWritten: writeHashes && problems.length === 0,
  rows,
  problems
};

if (asJson) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`SkillPack v1 validation  (${PACK_DIR})`);
  console.log(`pack=${result.manifestVersion}  site=${result.siteId}  skills=${result.skillCount}  totalChars=${result.totalChars}`);
  console.log('');
  for (const row of rows) {
    console.log(`${row.ok ? 'PASS' : 'FAIL'}  ${row.slug.padEnd(24)} ${String(row.chars).padStart(6)} chars  ${row.version}`);
  }
  if (problems.length) {
    console.log('');
    console.log(`Problems (${problems.length}):`);
    for (const problem of problems) console.log(`  - ${problem}`);
  } else {
    console.log('');
    console.log(writeHashes ? 'All checks passed; manifest sha256 rewritten.' : 'All checks passed.');
  }
}

process.exit(problems.length ? 1 : 0);
