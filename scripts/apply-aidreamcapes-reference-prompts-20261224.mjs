import fs from 'node:fs';
import crypto from 'node:crypto';
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  if (!a.startsWith('--')) return [a, true];
  const i = a.indexOf('=');
  return i === -1 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)];
}));
const applying = Boolean(args.apply);
const planning = Boolean(args.plan);
if (applying === planning) throw new Error('Use exactly one of --plan or --apply');
if (applying && args.confirm !== 'aidreamcapes-reference-prompts-20261224') throw new Error('Missing --confirm=aidreamcapes-reference-prompts-20261224');
const manifestFile = args.manifest || '/tmp/aidreamcapes-reference-prompts-20261224.manifest.json';
const inverseFile = args.inverse || '/tmp/aidreamcapes-reference-prompts-20261224.inverse.json';
const reportFile = args.report || '/tmp/aidreamcapes-reference-prompts-20261224.report.json';
const SITE_ID = 'site_aidreamcapes';
const PROTECTED_SITE_ID = 'site_dreamshoot';
const envText = fs.readFileSync('.env.local', 'utf8');
const dbLine = envText.split(/\r?\n/).find((line) => line.startsWith('DATABASE_URL='));
if (!dbLine) throw new Error('DATABASE_URL missing');
process.env.DATABASE_URL = dbLine.slice('DATABASE_URL='.length).replace(/^"|"$/g, '');
const { PrismaClient } = await import('@prisma/client');
const db = new PrismaClient();
const IMG_REF = /@img|@image|参考图\s*\d|图片\s*\d|图\s*\d|\b(?:reference\s+image|image)\s*#?\s*\d|\bphoto\s*#?\s*\d/i;
const REFERENCE_SENTENCE = 'Use Image 1 as the reference image and keep its appearance consistent.';
const VIDEO_REPLACEMENTS = [
  ['product/vanity + identity reference', 'product/vanity reference (Image 1) + identity reference'],
  ['court/product + two identity references', 'court/product reference (Image 1) + two identity references'],
  ['finished-drink + identity reference', 'finished-drink reference (Image 1) + identity reference'],
  ['product + identity reference', 'product reference (Image 1) + identity reference']
];
const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
function stable(value) {
  if (value === undefined) return '"<undefined>"';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
}
const hash = (value) => crypto.createHash('sha256').update(typeof value === 'string' ? value : stable(value)).digest('hex');
function cardKind(card) {
  if (card?.kind === 'photo') return 'photo';
  if (card?.kind === 'video' || card?.kind === 'clip' || card?.kind === 'scene') return 'video';
  return undefined;
}
function cardLabel(card) {
  return typeof card?.label === 'string' ? card.label : typeof card?.title === 'string' ? card.title : '';
}
function cardsWithPaths(contentJson) {
  const out = [];
  const sections = contentJson?.sections;
  const order = Array.isArray(contentJson?.sectionsOrder) ? contentJson.sectionsOrder : [];
  for (const sectionId of order) {
    const section = sections?.[sectionId];
    if (!isRecord(section) || section.type !== 'aidreamcapes_v2_page') continue;
    const data = section.settings?.data;
    if (!isRecord(data)) continue;
    const base = `contentJson.sections.${sectionId}.settings.data`;
    if (isRecord(data.templateDefinition?.card)) out.push({ path: `${base}.templateDefinition.card`, card: data.templateDefinition.card });
    const picker = data.visual?.picker;
    if (isRecord(picker) && Array.isArray(picker.cards)) picker.cards.forEach((card, index) => { if (isRecord(card)) out.push({ path: `${base}.visual.picker.cards[${index}]`, card }); });
    if (Array.isArray(data.workspaceCases)) data.workspaceCases.forEach((card, index) => { if (isRecord(card)) out.push({ path: `${base}.workspaceCases[${index}]`, card }); });
    if (Array.isArray(data.examples?.groups)) data.examples.groups.forEach((group, gi) => { if (Array.isArray(group?.items)) group.items.forEach((card, ii) => { if (isRecord(card)) out.push({ path: `${base}.examples.groups[${gi}].items[${ii}]`, card }); }); });
  }
  return out;
}
function getAtPath(root, path) {
  let current = root;
  for (const part of path.replace(/^contentJson\.?/, '').split(/\.|\[(\d+)\]/).filter((value) => value !== undefined && value !== '')) {
    if (current === undefined || current === null) return undefined;
    current = current[part];
  }
  return current;
}
function setAtPath(root, path, value) {
  const parts = path.replace(/^contentJson\.?/, '').split(/\.|\[(\d+)\]/).filter((part) => part !== undefined && part !== '');
  let current = root;
  for (let i = 0; i < parts.length - 1; i += 1) current = current[parts[i]];
  current[parts[parts.length - 1]] = value;
}
function transformPrompt(prompt, kind) {
  if (IMG_REF.test(prompt)) return prompt;
  if (kind === 'video') {
    let next = prompt;
    for (const [from, to] of VIDEO_REPLACEMENTS) {
      if (next.includes(from)) next = next.split(from).join(to);
    }
    if (next === prompt) next = `${prompt.trimEnd()}\n\n${REFERENCE_SENTENCE}`;
    return next;
  }
  return `${prompt.trimEnd()}\n\n${REFERENCE_SENTENCE}`;
}
function ownerTargets(pages) {
  const parsed = pages.map((page) => ({ page, entries: cardsWithPaths(page.contentJson) }));
  const aliasClaims = new Set();
  for (const { entries } of parsed) for (const { card } of entries) {
    if (Array.isArray(card.publicAliases)) for (const alias of card.publicAliases) if (typeof alias === 'string' && alias) aliasClaims.add(alias);
  }
  const byKey = new Map();
  for (const { page, entries } of parsed) for (const { card } of entries) {
    const kind = cardKind(card);
    const image = isRecord(card.image) ? card.image : undefined;
    const label = cardLabel(card);
    const slug = typeof card.publicSlug === 'string' ? card.publicSlug : '';
    if (!kind || !image?.src || !label || !slug) continue;
    if (typeof card.detailAliasOf === 'string' && card.detailAliasOf) continue;
    if (aliasClaims.has(slug)) continue;
    const key = `${kind}:${slug}`;
    if (byKey.has(key)) byKey.get(key).owners.add(page.slug);
    else byKey.set(key, { kind, slug, label, card, owners: new Set([page.slug]), ownerSlug: page.slug });
  }
  const targets = new Map();
  for (const entry of byKey.values()) {
    if (entry.owners.size !== 1) continue;
    const prompt = typeof entry.card.prompt === 'string' ? entry.card.prompt : '';
    if (!prompt.trim() || IMG_REF.test(prompt)) continue;
    targets.set(`${entry.kind}:${entry.slug}`, { ...entry, prompt });
  }
  return targets;
}
function protectedHash(tx, pages) {
  const rows = pages.filter((page) => page.siteId === PROTECTED_SITE_ID).map((page) => ({ id: page.id, content: page.contentJson }));
  return hash(rows);
}
async function main() {
  const pages = await db.livePage.findMany({ where: { siteId: SITE_ID }, select: { id: true, siteId: true, slug: true, contentJson: true, updatedAt: true } });
  if (applying) {
    const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    if (manifest.siteId !== SITE_ID || manifest.version !== 1) throw new Error('Manifest metadata mismatch');
    const beforeProtected = await db.livePage.findMany({ where: { siteId: PROTECTED_SITE_ID }, select: { id: true, contentJson: true } }).then(hash);
    const report = await db.$transaction(async (tx) => {
      const opsByPage = new Map();
      for (const pagePlan of manifest.pages) {
        const row = await tx.livePage.findUnique({ where: { id: pagePlan.pageId }, select: { id: true, siteId: true, slug: true, contentJson: true, updatedAt: true } });
        if (!row || row.siteId !== SITE_ID || row.slug !== pagePlan.slug) throw new Error(`Page missing: ${pagePlan.slug}`);
        const beforeHash = hash(row.contentJson);
        if (beforeHash !== pagePlan.beforeContentHash) throw new Error(`Page content drifted: ${pagePlan.slug}`);
        const cloned = structuredClone(row.contentJson);
        for (const op of pagePlan.operations) {
          const current = getAtPath(cloned, op.path);
          if (!isRecord(current) || current.prompt !== op.beforePrompt) throw new Error(`Prompt drifted: ${pagePlan.slug} ${op.path}`);
          current.prompt = op.afterPrompt;
        }
        const afterHash = hash(cloned);
        if (afterHash !== pagePlan.afterContentHash) throw new Error(`Deterministic transform mismatch: ${pagePlan.slug}`);
        const updated = await tx.livePage.updateMany({
          where: { id: row.id, siteId: SITE_ID, slug: row.slug, updatedAt: row.updatedAt },
          data: { contentJson: cloned }
        });
        if (updated.count !== 1) throw new Error(`Concurrent edit detected: ${pagePlan.slug}`);
        const readback = await tx.livePage.findUnique({ where: { id: row.id }, select: { contentJson: true } });
        if (hash(readback.contentJson) !== afterHash) throw new Error(`Readback hash mismatch: ${pagePlan.slug}`);
        opsByPage.set(pagePlan.slug, pagePlan.operations.length);
      }
      const afterProtected = await tx.livePage.findMany({ where: { siteId: PROTECTED_SITE_ID }, select: { id: true, contentJson: true } }).then(hash);
      if (beforeProtected !== afterProtected) throw new Error('Protected MyDreamShoots data changed');
      const inverse = {
        version: 1,
        siteId: SITE_ID,
        kind: 'inverse-manifest',
        sourceManifestHash: hash(manifest),
        createdAt: new Date().toISOString(),
        pages: manifest.pages.map((page) => ({
          pageId: page.pageId,
          slug: page.slug,
          beforeContentHash: page.afterContentHash,
          afterContentHash: page.beforeContentHash,
          operations: page.operations.map((op) => ({ ...op, beforePrompt: op.afterPrompt, afterPrompt: op.beforePrompt, beforePromptHash: op.afterPromptHash, afterPromptHash: op.beforePromptHash }))
        }))
      };
      fs.writeFileSync(inverseFile, `${JSON.stringify(inverse, null, 2)}\n`);
      const operationCount = manifest.summary?.operations ?? manifest.pages.reduce((total, page) => total + page.operations.length, 0);
      return { ok: true, mode: 'apply', siteId: SITE_ID, manifestHash: hash(manifest), pages: manifest.pages.length, operations: operationCount, protectedHashBefore: beforeProtected, protectedHashAfter: afterProtected, inverse: inverseFile };
    }, { isolationLevel: 'Serializable', timeout: 180000 });
    fs.writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  if (!planning) throw new Error('Use --plan');
  const targets = ownerTargets(pages);
  const targetPrompts = new Map();
  for (const target of targets.values()) {
    const after = transformPrompt(target.prompt, target.kind);
    const existing = targetPrompts.get(target.prompt);
    if (existing && existing.after !== after) throw new Error(`Prompt shared with conflicting transform: ${target.slug}`);
    targetPrompts.set(target.prompt, { after, kind: target.kind, sourceSlug: target.slug });
  }
  const pagePlans = [];
  let operations = 0;
  const previews = [];
  for (const page of pages) {
    const entries = cardsWithPaths(page.contentJson);
    const operationsForPage = [];
    for (const { path, card } of entries) {
      const prompt = typeof card.prompt === 'string' ? card.prompt : '';
      const transform = targetPrompts.get(prompt);
      if (!transform) continue;
      const kind = cardKind(card) ?? transform.kind;
      const afterPrompt = transformPrompt(prompt, kind);
      if (afterPrompt === prompt) continue;
      operationsForPage.push({
        path,
        label: cardLabel(card),
        slug: typeof card.publicSlug === 'string' ? card.publicSlug : undefined,
        kind,
        beforePrompt: prompt,
        afterPrompt,
        beforePromptHash: hash(prompt),
        afterPromptHash: hash(afterPrompt)
      });
      if (previews.length < 12) previews.push({ page: page.slug, path, label: cardLabel(card), kind, before: prompt.slice(0, 120), after: afterPrompt.slice(0, 180) });
    }
    if (!operationsForPage.length) continue;
    const cloned = structuredClone(page.contentJson);
    for (const op of operationsForPage) {
      const target = getAtPath(cloned, op.path);
      if (!isRecord(target) || target.prompt !== op.beforePrompt) throw new Error(`Path verification failed: ${page.slug} ${op.path}`);
      target.prompt = op.afterPrompt;
    }
    pagePlans.push({
      pageId: page.id,
      slug: page.slug,
      beforeContentHash: hash(page.contentJson),
      afterContentHash: hash(cloned),
      updatedAt: page.updatedAt.toISOString(),
      operations: operationsForPage
    });
    operations += operationsForPage.length;
  }
  const manifest = {
    version: 1,
    kind: 'field-level-prompt-reference-manifest',
    siteId: SITE_ID,
    createdAt: new Date().toISOString(),
    contract: 'Only card.prompt fields in site_aidreamcapes are changed; each page is compare-and-set by full content hash, prompt hash and updatedAt; inverse manifest is generated on apply.',
    summary: {
      ownerTargetCards: targets.size,
      uniqueTargetPrompts: targetPrompts.size,
      pages: pagePlans.length,
      operations,
      byKind: [...targets.values()].reduce((acc, item) => { acc[item.kind] = (acc[item.kind] ?? 0) + 1; return acc; }, {})
    },
    pages: pagePlans
  };
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(JSON.stringify({ ok: true, mode: 'plan', siteId: SITE_ID, manifest: manifestFile, manifestHash: hash(manifest), summary: manifest.summary, previews }, null, 2));
}
try { await main(); } finally { await db.$disconnect(); }
