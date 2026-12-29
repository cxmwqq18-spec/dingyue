#!/usr/bin/env node
// Regression coverage for unified @imgN prompt references: public "Image N"
// import conversion, legacy @actN normalization, reference-order reconciliation
// and the applied content manifest.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const sourcePath = path.join(process.cwd(), 'src/components/aidreamcapes-workspace/mention-prompt.tsx');
const source = fs.readFileSync(sourcePath, 'utf8');
const transpiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
}).outputText;
const mod = { exports: {} };
function mockRequire(id) {
  if (id.endsWith('.module.css')) return {};
  if (id === 'react') return { useCallback: () => {}, useEffect: () => {}, useMemo: () => {}, useRef: () => {}, useState: () => {} };
  if (id === 'lucide-react') return { ImageIcon: () => null, Music: () => null, UserRound: () => null, Video: () => null };
  if (id === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null, Fragment: Symbol('f') };
  if (id === '@/lib/mention-label') return { mentionDisplayLabel: (token, label, fallback = '') => ({ token, shortName: '', fullName: label || fallback, text: token, title: token }) };
  throw new Error(`Unexpected module: ${id}`);
}
new Function('require', 'module', 'exports', transpiled)(mockRequire, mod, mod.exports);
const { normalizeImportedImageReferences, pruneMissingMentions, normalizeLegacyMentionTokens, reconcileMentionReferences, serializeMentionFragment } = mod.exports;

const ari = { index: 1, tokenIndex: 1, key: 'actor:ari', label: 'Ari', url: '/ari.png', kind: 'actor' };
const mila = { index: 1, tokenIndex: 1, key: 'actor:mila', label: 'Mila', url: '/mila.png', kind: 'actor' };
const mug = { index: 1, tokenIndex: 2, key: 'image:mug', label: 'Entry 54', url: '/mug.png', kind: 'image' };
const cup = { index: 2, tokenIndex: 3, key: 'image:cup', label: 'Cup', url: '/cup.png', kind: 'image' };
const pendingMug = { index: 1, tokenIndex: 1, key: 'image:blob:mug', label: 'mug.png', url: 'blob:mug', kind: 'image', status: 'uploading' };
const committedMug = { index: 1, tokenIndex: 1, key: 'image:/api/local-assets/mug', label: 'mug.png', url: '/api/local-assets/mug', kind: 'image' };

// 1) Public detail prompt wording converts according to the current global order.
assert.equal(normalizeImportedImageReferences('Image 1 shows the product. Match Image 1.', [ari, mug]), '@img1 shows the product. Match @img1.');
assert.equal(normalizeImportedImageReferences('Image 1 product; Image 2 presenter.', [ari, mug]), '@img1 product; @img2 presenter.');
assert.equal(normalizeImportedImageReferences('Match Image #2 and 参考图1 and 图片2 and 图1.', [ari, mug]), 'Match @img2 and @img1 and @img2 and @img1.');
assert.equal(normalizeImportedImageReferences('@image1 equals Image1', [{ ...mug, tokenIndex: 1 }]), '@img1 equals @img1');
assert.equal(normalizeImportedImageReferences('Image 3 stays intact', [ari, mug]), 'Image 3 stays intact');
assert.equal(normalizeImportedImageReferences('Image 1 stays intact without references', []), 'Image 1 stays intact without references');

// 2) Legacy kind-scoped tokens normalize to the unified order.
assert.equal(pruneMissingMentions('角色@act1 使用产品 @img1', [ari, mug]), '角色@img1 使用产品 @img2');
assert.equal(pruneMissingMentions('角色@img1 使用产品 @img2', [ari, mug]), '角色@img1 使用产品 @img2');
assert.equal(pruneMissingMentions('角色@img1 使用@img3', [ari, mug]), '角色@img1 使用');

// 3) Adding an actor after a product chip shifts the product from @img1 to @img2.
assert.equal(reconcileMentionReferences('product @img1', [{ ...mug, tokenIndex: 1 }], [ari, mug]), 'product @img2');
// 4) Adding a product after an actor keeps the actor at @img1.
assert.equal(reconcileMentionReferences('actor @img1', [ari], [ari, mug]), 'actor @img1');
// 5) Removing an actor drops its chip and shifts the product back to @img1.
assert.equal(reconcileMentionReferences('角色@img1 使用@img2', [ari, mug], [{ ...mug, tokenIndex: 1 }]), '角色 使用@img1');
// 6) Replacing the actor in the same presenter slot keeps the chip index.
assert.equal(reconcileMentionReferences('actor @img1 product @img2', [ari, mug], [mila, mug]), 'actor @img1 product @img2');
// 7) Reordering product photos keeps each chip bound to the same image.
assert.equal(reconcileMentionReferences('@img1 then @img2', [{ ...mug, tokenIndex: 1, index: 1 }, { ...cup, tokenIndex: 2, index: 2 }], [{ ...cup, tokenIndex: 1, index: 1 }, { ...mug, tokenIndex: 2, index: 2 }]), '@img2 then @img1');
// 8) Removing a product photo removes its chip and shifts later products down.
assert.equal(reconcileMentionReferences('@img1 @img2 @img3', [ari, mug, cup], [ari, { ...cup, tokenIndex: 2, index: 1 }]), '@img1 @img2');
// 9) Completing an in-flight upload keeps the chip in the same slot.
assert.equal(reconcileMentionReferences('use @img1', [pendingMug], [committedMug]), 'use @img1');
// 10) A prompt pasted before references exist converts when references arrive.
assert.equal(normalizeImportedImageReferences(reconcileMentionReferences('Image 1 shows the product', [], [ari, mug]), [ari, mug]), '@img1 shows the product');
// 11) A prompt pasted before references exist, followed by actor then product, remaps correctly.
const pastedProduct = normalizeImportedImageReferences('Image 1 product', [{ ...mug, tokenIndex: 1 }]);
assert.equal(reconcileMentionReferences(pastedProduct, [{ ...mug, tokenIndex: 1 }], [ari, mug]), '@img2 product');
// 12) Tokens pasted before their references exist are preserved as plain text and activate later.
assert.equal(normalizeLegacyMentionTokens('use @act1 and @img1', []), 'use @act1 and @img1');
assert.equal(normalizeLegacyMentionTokens('use @act1 and @img1', [ari, mug]), 'use @img1 and @img2');
assert.equal(normalizeLegacyMentionTokens('keep @img3 untouched', [ari, mug]), 'keep @img3 untouched');
assert.equal(normalizeImportedImageReferences(normalizeLegacyMentionTokens('Image 1 product', []), [ari, mug]), '@img1 product');
// 12b) Legacy copy/paste label -> token conversion stays compatible.
assert.equal(pruneMissingMentions('@Ari uses @Entry 54', [ari, mug]), '@Ari uses @Entry 54');
// 12c) Copying from the editor writes canonical @imgN tokens, not display labels.
class FakeNode {
  static TEXT_NODE = 3;
  constructor(nodeType = 1, nodeName = '#fragment', textContent = '') {
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.textContent = textContent;
    this.childNodes = [];
  }
}
class FakeElement extends FakeNode {
  constructor(nodeName = 'DIV') {
    super(1, nodeName, '');
    this.dataset = {};
  }
}
globalThis.Node = FakeNode;
globalThis.HTMLElement = FakeElement;
const makeChip = (token, index, kind, label) => {
  const chip = new FakeElement('SPAN');
  chip.dataset = { mentionToken: token, mentionIndex: String(index), mentionKind: kind };
  chip.textContent = label;
  return chip;
};
const copyRoot = new FakeElement('#fragment');
copyRoot.childNodes = [
  new FakeNode(3, '#text', 'Style: same creator as '),
  makeChip('img', 1, 'actor', '@Vera'),
  new FakeNode(3, '#text', ' shows '),
  makeChip('img', 2, 'image', '@5701-4854-9f3f-d224eaeb739b-prod'),
  new FakeNode(3, '#text', ' and uses '),
  makeChip('img', 3, 'image', '@a2b4-4b44-9cbc-497b9afa5ca3-prod'),
  new FakeNode(3, '#text', '.')
];
assert.equal(
  serializeMentionFragment(copyRoot),
  'Style: same creator as @img1 shows @img2 and uses @img3.'
);

// 13) Applied content manifest: all 93 prompt updates contain a concrete Image N reference.
const manifestPath = path.join(process.cwd(), 'scripts/manifests/aidreamcapes-reference-prompts-20261224.manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const operations = manifest.pages.flatMap((page) => page.operations);
assert.equal(manifest.siteId, 'site_aidreamcapes');
assert.equal(operations.length, 93);
assert.equal(manifest.pages.length, 20);
assert.equal(operations.every((operation) => !/Image\s*#?\s*\d/i.test(operation.beforePrompt)), true);
assert.equal(operations.every((operation) => /Image\s*1/.test(operation.afterPrompt)), true);
assert.equal(operations.filter((operation) => operation.kind === 'video').every((operation) => /reference \(Image 1\)|Use Image 1/.test(operation.afterPrompt)), true);

console.log(JSON.stringify({ ok: true, unitScenarios: 13, manifest: { pages: manifest.pages.length, operations: operations.length }, workspace: 'mention-prompt-reference-tokens' }, null, 2));
