import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { chromium } from 'playwright';

// Video Remix workbench fixture: bundles the real component and drives the
// upload → prompt → quote → task → storyboard → generate → render flow against
// routed fixture APIs. No database, providers, billing, or external network.

const require = createRequire(import.meta.url);
const webpack = require('next/dist/compiled/webpack/webpack');
webpack.init();
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'aidreamcapes-video-remix-'));
const root = path.resolve('src/components/aidreamcapes-workspace');
const css = fs.readFileSync(path.join(root, 'ad-clone-workbench.module.css'), 'utf8');
const classes = Object.fromEntries([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((match) => [match[1], match[1]]));
fs.writeFileSync(path.join(folder, 'styles.js'), `module.exports=${JSON.stringify(classes)}`);
const mentionCss = fs.readFileSync(path.join(root, 'mention-prompt.module.css'), 'utf8');
const mentionClasses = Object.fromEntries([...mentionCss.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((match) => [match[1], match[1]]));
fs.writeFileSync(path.join(folder, 'mention-styles.js'), `module.exports=${JSON.stringify(mentionClasses)}`);
const selectCss = fs.readFileSync(path.join(root, 'workspace-select.module.css'), 'utf8');
const selectClasses = Object.fromEntries([...selectCss.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((match) => [match[1], match[1]]));
fs.writeFileSync(path.join(folder, 'select-styles.js'), `module.exports=${JSON.stringify(selectClasses)}`);

function transpile(sourceFile, outputName, replacements = []) {
  const source = fs.readFileSync(sourceFile, 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
  }).outputText;
  let patched = js;
  for (const [from, to] of replacements) patched = patched.replaceAll(from, to);
  fs.writeFileSync(path.join(folder, outputName), patched);
}

transpile('src/lib/client-csrf.ts', 'csrf.js');
transpile('src/lib/client-image-upload.ts', 'client-image-upload.js');
transpile('src/lib/mention-label.ts', 'mention-label.js');
transpile(path.join(root, 'mention-prompt.tsx'), 'mention-prompt.js', [
  ['./mention-prompt.module.css', './mention-styles.js'],
  ['@/lib/mention-label', './mention-label.js']
]);
transpile(path.join(root, 'workspace-select.tsx'), 'workspace-select.js', [
  ['./workspace-select.module.css', './select-styles.js']
]);
transpile('src/components/model-logo.tsx', 'model-logo.js');
transpile('src/lib/aidreamcapes-workspace/types.ts', 'types.js');
transpile('src/lib/aidreamcapes-workspace/catalogs.ts', 'catalogs.js');
transpile('src/lib/aidreamcapes-workspace/capabilities.ts', 'capabilities.js', [['@/lib/types', './types.js']]);
transpile('src/lib/ai-channel-smart-core.ts', 'smart-core.js');
transpile('src/lib/aidreamcapes-workspace/actor-looks.ts', 'actor-looks.js');
transpile('src/lib/aidreamcapes-workspace/task-status.ts', 'task-status.js');
transpile('src/lib/video-provider-policy.ts', 'video-provider-policy.js');
transpile('src/lib/aidreamcapes-workspace/ad-clone-task.ts', 'ad-clone-task.js');
const actorImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
transpile('src/lib/aidreamcapes-workspace/families.ts', 'families.js', [
  ['./capabilities', './capabilities.js'],
  ['./types', './types.js'],
  ['@/lib/ai-channel-smart-core', './smart-core.js']
]);
transpile(path.join(root, 'ad-clone-workbench.tsx'), 'ad-clone-workbench.js', [
  ['./ad-clone-workbench.module.css', './styles.js'],
  ['@/lib/client-csrf', './csrf.js'],
  ['@/lib/aidreamcapes-workspace/families', './families.js'],
  ['@/lib/aidreamcapes-workspace/actor-looks', './actor-looks.js'],
  ['@/lib/client-image-upload', './client-image-upload.js'],
  ['@/components/model-logo', './model-logo.js'],
  ['@/lib/aidreamcapes-workspace/task-status', './task-status.js'],
  ['@/lib/video-provider-policy', './video-provider-policy.js'],
  ['@/lib/aidreamcapes-workspace/ad-clone-task', './ad-clone-task.js'],
  ['./media-picker', './media-picker-stub.js'],
  ['./mention-prompt', './mention-prompt.js'],
  ['./presenter-picker', './presenter-picker-stub.js'],
  ['./product-url-import', './product-url-import-stub.js'],
  ['./workspace-select', './workspace-select.js']
]);

// Lightweight fixture stand-ins for the three dialogs whose own modules pull in
// the full customer asset store. The real Ad Clone wiring (tiles, labels,
// @mentions and submit payload) is what this smoke exercises.
fs.writeFileSync(path.join(folder, 'media-picker-stub.js'), `
const React = require('react');
function MediaPicker({ open, onClose, onUploadFiles, onPickUrls, onPickLabels }) {
  if (!open) return null;
  return React.createElement('section', { role: 'dialog', 'aria-label': 'Add reference media' },
    React.createElement('h2', null, 'Add media'),
    React.createElement('button', { type: 'button', onClick: () => {
      const file = new File(['image-bytes'], 'product-photo.png', { type: 'image/png' });
      onUploadFiles([file]);
      onClose();
    } }, 'Choose files'),
    React.createElement('button', { type: 'button', onClick: () => {
      onPickLabels?.({ '/api/local-assets/fixture/library-photo.png': 'Library bottle' });
      onPickUrls(['/api/local-assets/fixture/library-photo.png']);
      onClose();
    } }, 'Pick library photo')
  );
}
module.exports = { MediaPicker };
`);
fs.writeFileSync(path.join(folder, 'presenter-picker-stub.js'), `
const React = require('react');
function PresenterPicker({ open, actors = [], onClose, onSelect }) {
  if (!open) return null;
  return React.createElement('section', { role: 'dialog', 'aria-label': 'Choose AI actor' },
    React.createElement('h2', null, 'Choose AI actor'),
    React.createElement('button', { type: 'button', onClick: () => {
      onSelect(actors[0], undefined);
      onClose();
    } }, 'Choose Maya')
  );
}
module.exports = { PresenterPicker };
`);
fs.writeFileSync(path.join(folder, 'product-url-import-stub.js'), `
const React = require('react');
function ProductUrlImport({ onImportedMany }) {
  return React.createElement('section', { 'aria-label': 'Product URL import' },
    React.createElement('h2', null, 'Import from a product page'),
    React.createElement('button', { type: 'button', onClick: () => {
      onImportedMany([{ id: 'product-1', previewUrl: '/api/local-assets/fixture/imported-product.png', label: 'Fixture serum' }]);
    } }, 'Import fixture product')
  );
}
module.exports = { ProductUrlImport };
`);

fs.writeFileSync(path.join(folder, 'entry.js'), `
const React = require('react');
const { createRoot } = require('react-dom/client');
const { AdCloneWorkbench } = require('./ad-clone-workbench');
createRoot(document.getElementById('app')).render(React.createElement(AdCloneWorkbench, {
  siteId: 'site_aidreamcapes',
  customerId: window.guest ? undefined : 'fixture-customer',
  csrfToken: 'fixture-csrf',
  loginHref: '/login',
  onOpenTask: (taskId) => { window.openedTask = taskId; },
  onOpenSubtitles: (taskId) => { window.openedSubtitles = taskId; },
  prefill: window.prefill ? {
    nonce: 'prefill-smoke',
    prompt: 'Keep the product color and camera angle.',
    videoUrl: '/api/sites/site_aidreamcapes/aivideosugc/assets/video-1/download',
    images: ['/api/local-assets/fixture/product-photo.png'],
    modelChannelId: 'chan-1',
    duration: 10,
    aspect: '16:9',
    resolution: '720p',
    notice: 'Loaded from Library. Edit the prompt or settings and generate again.'
  } : null,
  onPrefillConsumed: () => { window.prefillConsumed = true; }
}));
`);
await new Promise((resolve, reject) => {
  webpack.webpack({
    mode: 'production', target: 'web', entry: path.join(folder, 'entry.js'),
    output: { path: folder, filename: 'bundle.js' },
    resolve: { modules: [path.resolve('node_modules')] },
    optimization: { minimize: false }
  }, (error, stats) => (error || stats.hasErrors() ? reject(error || new Error(stats.toString({ all: false, errors: true }))) : resolve()));
});
const bundle = fs.readFileSync(path.join(folder, 'bundle.js'), 'utf8');

const prefix = '/api/sites/site_aidreamcapes/aivideosugc';
const channel = {
  id: 'chan-1', label: 'Seedance 2.5', model: 'seedance-2-5', available: true,
  durations: [5, 10, 15, 30], durationMode: 'range', minDuration: 4, maxDuration: 30,
  billingMode: 'per_second', aspects: ['9:16', '16:9', '1:1'], resolutions: ['480p', '720p'],
  nativeSpeech: false, audioReference: true, referenceImageMax: 12, videoReferenceMax: 10, audioReferenceMax: 3,
  firstFrame: false, lastFrame: false, multiReference: true, features: { output4k: false, videoExtension: false, actorReplacement: false, advancedShotTools: false }
};
const family = {
  key: 'seedance-2-5', displayName: 'Seedance 2.5', available: true,
  durations: channel.durations, durationMode: channel.durationMode, minDuration: 4, maxDuration: 30,
  aspects: channel.aspects, resolutions: channel.resolutions, nativeSpeech: false,
  referenceImageMax: 12, videoReferenceMax: 10, audioReferenceMax: 3, channels: ['chan-1']
};
// A video-capable family without audio-reference support. Ad Clone must never
// list it, even when the catalog's default points at it.
const silentChannel = {
  ...channel, id: 'silent-1', label: 'Silent Model', model: 'silent-model',
  audioReference: false, audioReferenceMax: 0, referenceImageMax: 4, videoReferenceMax: 5
};
const silentFamily = {
  ...family, key: 'silent-model', displayName: 'Silent Model', audioReferenceMax: 0, channels: ['silent-1']
};
const catalog = {
  scenes: [
    { id: 'text_to_video', name: 'Text to video', summary: 'Describe any idea.', tags: [], needsActor: false, structureField: 'description', styleDefault: 'natural', styleOptions: [{ value: 'natural', label: 'Natural' }], sections: [{ id: 'idea', label: 'Your idea', fields: [{ id: 'description', label: 'Describe your video', hint: '', type: 'textarea', required: true }] }], refImagePolicy: [], cover: 'product', productNoun: 'idea', version: '1' },
    { id: 'process_demo', name: 'Product demo', summary: 'Show how it works.', tags: [], needsActor: false, structureField: 'steps', styleDefault: 'professional', styleOptions: [{ value: 'professional', label: 'Professional' }], sections: [{ id: 'product', label: 'Your product', fields: [{ id: 'productImages', label: 'Product images', hint: '', type: 'images', required: true, refKind: 'product', min: 1, max: 4 }, { id: 'steps', label: 'How to use it', hint: '', type: 'textarea', required: true }] }], refImagePolicy: ['product'], cover: 'product', productNoun: 'product', version: '1' }
  ],
  actors: [{
    actorId: 'actor-1', name: 'Maya', imageUrl: actorImage, gender: 'female', ageRange: '25-30',
    identityPrompt: 'Maya, natural presenter', scene: 'Kitchen',
    voice: { voiceId: 'v1', gender: 'female', timbre: 'warm', language: 'en', vocalProfile: 'warm', refAudio: '', speed: 1, pitch: 1 }
  }], models: [channel, silentChannel], families: [family, silentFamily], familyPickerEnabled: true, defaultFamilyKey: 'silent-model',
  languages: [{ value: 'en', label: 'English' }], aspects: ['9:16', '1:1', '16:9'],
  durations: [{ value: 10, label: '10s', credits: 120, generationAvailable: true }],
  limitations: [], imageReferenceMax: 4
};

let taskState = null;
let failNextShot = false;
const calls = { quote: [], taskPost: [], actions: [], consents: [] };
const unexpected = [];
const errors = [];

function freshTask() {
  return {
    taskId: 'task-1', siteId: 'site_aidreamcapes', customerId: 'fixture-customer', sceneId: 'text_to_video',
    title: 'Video remix', status: 'draft', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    revision: 1, input: {}, storyboardStale: false, storyboardHistory: [], revisions: [], videoHistory: []
  };
}

const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {})
});
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 1000 } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'duration', { configurable: true, get() { return 12.4; } });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get() { return 720; } });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get() { return 1280; } });
  });
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/fixture') {
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><meta charset="utf-8"><title>Video remix fixture</title><style>*{box-sizing:border-box}body{margin:0;padding:28px;background:#f4f5f8;font-family:Arial,sans-serif}button,input,textarea,select{font:inherit}${css}</style><div id="app"></div><script>window.guest=${url.searchParams.has('guest')};window.prefill=${url.searchParams.has('prefill')};</script><script>${bundle.replaceAll('</script', '<\\/script')}</script>`
      });
    }
    if (url.pathname === '/result.mp4') return route.fulfill({ status: 200, contentType: 'video/mp4', body: Buffer.from('') });
    if (url.pathname.startsWith('/assets/model-logos/')) return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' });
    if (url.pathname.startsWith('/api/local-assets/')) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64') });
    }
    const customerAssetsPath = '/api/sites/site_aidreamcapes/customers/fixture-customer/assets';
    if (url.pathname === customerAssetsPath && request.method() === 'POST') {
      assert.equal(request.headers()['x-csrf-token'], 'fixture-csrf');
      const text = request.postData() ?? '';
      assert.match(text, /name="role"\r?\n\r?\ninput/);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ok: true, asset: {
        id: 'image-1', previewUrl: '/api/local-assets/fixture/product-photo.png', label: 'product-photo', mimeType: 'image/png', role: 'input'
      } }) });
    }
    if (url.pathname.startsWith('/fixture/') && /\.(png|jpg|webp)$/.test(url.pathname)) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64') });
    }
    if (!url.pathname.startsWith(prefix)) { unexpected.push(request.url()); return route.abort(); }
    const suffix = url.pathname.slice(prefix.length);
    const method = request.method();
    const reply = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (method !== 'GET') assert.equal(request.headers()['x-csrf-token'], 'fixture-csrf');
    if (suffix === '/catalog' && method === 'GET') return reply({ catalog });
    if (suffix === '/reference-upload' && method === 'POST') {
      const text = request.postData() ?? '';
      if (text.includes('video/mp4')) {
        return reply({
          asset: {
            id: 'video-1', url: `${prefix}/assets/video-1/download`, mimeType: 'video/mp4', size: 100,
            durationSeconds: 12.4, width: 720, height: 1280, hasAudio: true
          }
        }, 201);
      }
      return reply({ asset: { id: 'image-1', url: `${prefix}/assets/image-1/download`, mimeType: 'image/png', size: 100 } }, 201);
    }
    if (/^\/assets\/(video-1|image-1)\/download$/.test(suffix)) {
      return route.fulfill({ status: 200, contentType: suffix.includes('image') ? 'image/png' : 'video/mp4', body: Buffer.from('') });
    }
    if (suffix === '/clones/consents' && method === 'POST') {
      const body = request.postDataJSON();
      assert.equal(body.workflow, 'ad_reference');
      assert.equal(body.scope, 'ad_reference');
      assert.equal(body.rightsConfirmed, true);
      assert.equal(body.sourceAssetId, 'video-1');
      calls.consents.push(body);
      return reply({ consent: { id: 'consent-1', revision: 1 } }, 201);
    }
    if (suffix === '/generation-quote' && method === 'POST') {
      const body = request.postDataJSON();
      calls.quote.push(body);
      return reply({ quote: { available: true, credits: 120 } });
    }
    if (suffix === '/tasks' && method === 'GET') {
      return reply({ tasks: taskState ? [taskState] : [], total: taskState ? 1 : 0 });
    }
    if (suffix === '/tasks' && method === 'POST') {
      const body = request.postDataJSON();
      calls.taskPost.push(body);
      taskState = freshTask();
      taskState.sceneId = body.sceneId;
      taskState.input = body.input;
      taskState.title = body.title;
      return reply({ task: taskState }, 201);
    }
    if (suffix === '/tasks/task-1' && method === 'GET') {
      return reply({ task: taskState });
    }
    if (suffix.startsWith('/tasks/task-1/quote')) {
      assert.equal(url.searchParams.get('action'), 'generate_shot');
      return reply({ quote: { available: true, credits: 120, quoteToken: 'qt-1' } });
    }
    if (suffix === '/tasks/task-1/actions' && method === 'POST') {
      const body = request.postDataJSON();
      calls.actions.push(body);
      if (body.action === 'storyboard') {
        taskState = {
          ...taskState, revision: taskState.revision + 1, status: 'storyboard_ready',
          storyboard: { scenePlan: { strategy: 'single', scenes: ['x'], mainScene: 'x', reason: 'Direct prompt' }, lang: 'en', source: 'user_edited', shots: [{ shotId: 'shot-1', start: 0, end: 12, duration: 12, visual: 'x', voiceover: '', environment: '', refKinds: [], refImgs: {}, camera: 'static', framing: 'medium', lighting: 'natural', expression: '', genStatus: 'pending', locked: false, versions: [], prompt: '' }], colorGrade: 'natural', musicGenre: 'none', version: '1' }
        };
      } else if (body.action === 'generate_shot') {
        assert.equal(body.shotId, 'shot-1');
        assert.equal(body.quoteToken, 'qt-1');
        taskState = failNextShot ? {
          ...taskState, revision: taskState.revision + 1, operation: { action: 'generate_shot', state: 'done' },
          storyboard: { ...taskState.storyboard, shots: taskState.storyboard.shots.map((shot) => ({
            ...shot, genStatus: 'fail',
            error: 'ai_provider_video_failed: provider_route_unavailable: The selected video model is temporarily unavailable. Choose another model or try again later. No credits were charged.',
            versions: []
          })) }
        } : {
          ...taskState, revision: taskState.revision + 1, operation: { action: 'generate_shot', state: 'done' },
          storyboard: { ...taskState.storyboard, shots: taskState.storyboard.shots.map((shot) => ({ ...shot, genStatus: 'done', versions: [{ vid: 'v1', status: 'done', clipUrl: `${prefix}/clip.mp4` }] })) }
        };
      } else if (body.action === 'render') {
        taskState = { ...taskState, revision: taskState.revision + 1, status: 'completed', video: { status: 'done', finalUrl: 'http://localhost/result.mp4' } };
      }
      return reply({ task: taskState }, 202);
    }
    unexpected.push(`${method} ${suffix}`);
    return reply({ error: 'not_found' }, 404);
  });

  // Guest screen
  await page.goto('http://localhost/fixture?guest=1');
  await page.getByRole('heading', { name: 'Your references stay in your workspace' }).waitFor();

  // Signed-in flow
  await page.goto('http://localhost/fixture');
  await page.getByRole('heading', { name: 'Reference video', exact: true }).waitFor();

  // Only audio-reference-capable models are listed; the silent family is hidden
  // even though it is the catalog default.
  const modelSelect = page.getByRole('combobox', { name: 'Video model' });
  await page.waitForFunction(() => document.querySelector('[role="combobox"][aria-label="Video model"]')?.textContent?.includes('Seedance 2.5'));
  assert.match(await modelSelect.textContent(), /Seedance 2\.5/);
  await modelSelect.click();
  await page.getByRole('option', { name: /Seedance 2\.5/ }).waitFor();
  assert.equal(await page.getByRole('option', { name: /Silent Model/ }).count(), 0);
  await page.keyboard.press('Escape');

  const videoInput = page.locator('input[type=file][accept*="video"]');
  await videoInput.setInputFiles({ name: 'reference.mp4', mimeType: 'video/mp4', buffer: Buffer.from('fixture') });
  await page.locator('video').first().waitFor();
  await page.evaluate(() => { document.querySelector('video')?.dispatchEvent(new Event('loadedmetadata')); });
  await page.waitForFunction(() => document.body.innerText.includes('12.4s'));

  // The prompt is the shared @mention editor, not a plain textarea.
  const promptEditor = page.getByRole('textbox', { name: 'Describe the changes' });
  await promptEditor.fill('Replace the product from 0-5s with the product in @img1.');
  assert.match(await promptEditor.textContent(), /@img1/);

  // Reused Home reference controls: Add media (upload), Add media (library),
  // Choose AI actor, and Import URL all append labeled @imgN references.
  await page.getByRole('button', { name: 'Add media' }).click();
  await page.getByRole('dialog', { name: 'Add reference media' }).waitFor();
  await page.getByRole('button', { name: 'Choose files' }).click();
  await page.getByText('@img1 · product-photo').first().waitFor();
  await page.getByRole('button', { name: 'Add media' }).click();
  await page.getByRole('button', { name: 'Pick library photo' }).click();
  await page.getByText('@img2 · Library bottle').first().waitFor();
  await page.getByRole('button', { name: 'Choose AI actor' }).click();
  await page.getByRole('dialog', { name: 'Choose AI actor' }).waitFor();
  await page.getByRole('button', { name: 'Choose Maya' }).click();
  await page.getByText('@img3 · Maya').first().waitFor();
  await page.getByRole('button', { name: 'Import URL' }).click();
  await page.getByRole('dialog', { name: 'Import URL' }).waitFor();
  await page.getByRole('button', { name: 'Import fixture product' }).click();
  await page.getByText('@img4 · Fixture serum').first().waitFor();
  await page.waitForFunction(() => !document.querySelector('[role="dialog"][aria-label="Import URL"]'));
  // Typing "@" opens the reference menu for both insertText/IME-style input
  // and fast typing, where the browser can settle the caret after `input`.
  await promptEditor.fill('');
  await promptEditor.click();
  await page.keyboard.insertText('@');
  await page.getByRole('option', { name: /@img1/ }).waitFor({ timeout: 5000 });
  await page.keyboard.press('Escape');
  await promptEditor.fill('');
  await promptEditor.click();
  await page.keyboard.type('hello @');
  await page.getByRole('option', { name: /@img1/ }).waitFor({ timeout: 5000 });
  await page.keyboard.press('Escape');
  // After a chip + Chinese text + IME composition, @ still opens and scrolling
  // the page repositions the menu instead of dismissing it.
  await promptEditor.fill('');
  await promptEditor.click();
  await page.keyboard.insertText('将产品替换成');
  await page.keyboard.type('@');
  await page.getByRole('option', { name: /@img2/ }).click();
  await promptEditor.evaluate((el) => {
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '，然后' }));
    document.execCommand('insertText', false, '，然后产品信息替换成');
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '，然后产品信息替换成' }));
  });
  await page.keyboard.insertText('@');
  await page.getByRole('option', { name: /@img1/ }).waitFor({ timeout: 5000 });
  await page.evaluate(() => window.scrollBy(0, 24));
  await page.waitForTimeout(120);
  await page.getByRole('option', { name: /@img1/ }).waitFor({ timeout: 5000 });
  await page.keyboard.press('Escape');
  // Choose a real mention from the menu and confirm it becomes a labeled chip.
  await promptEditor.fill('Replace the product from 0-5s with the product in ');
  await promptEditor.click();
  await page.keyboard.type('@img1');
  await page.getByRole('option', { name: /@img1/ }).click();
  await page.keyboard.type('.');
  await page.waitForFunction(() => document.querySelector('[role="textbox"][aria-label="Describe the changes"]')?.textContent?.includes('product-photo'));

  // Timed editor: only the valid composed prompt reaches quote/task.
  await page.getByRole('button', { name: '+ Add timed change' }).click();
  await page.getByLabel('Timed change 1 start second').fill('6');
  await page.getByLabel('Timed change 1 end second').fill('10');
  await page.getByLabel('Timed change 1 description').fill('Show @img1 in a close-up.');
  assert.equal(await page.getByRole('checkbox').count(), 0, 'Ad Clone must not require a permission checkbox before generating');
  await page.getByText('Estimated 120 credits for a 12s clip.').waitFor();
  if (process.env.SMOKE_SCREENSHOT) await page.screenshot({ path: process.env.SMOKE_SCREENSHOT, fullPage: true });
  const composed = 'Replace the product from 0-5s with the product in @img1.\nFrom 6s to 10s: Show @img1 in a close-up.';
  await page.getByRole('button', { name: /^Generate$/ }).click();
  await page.getByRole('heading', { name: 'Your remix' }).waitFor();
  assert.equal(calls.taskPost.length, 1);
  const posted = calls.taskPost[0];
  assert.equal(posted.sceneId, 'process_demo');
  assert.equal(posted.input.direct, true);
  assert.equal(posted.input.sourceModule, 'ad_clone');
  assert.equal(posted.input.creativeDirection, composed);
  assert.deepEqual(posted.input.referenceVideos, [`${prefix}/assets/video-1/download`]);
  assert.deepEqual(posted.input.images.productImages, [
    '/api/local-assets/fixture/product-photo.png',
    '/api/local-assets/fixture/library-photo.png',
    actorImage,
    '/api/local-assets/fixture/imported-product.png'
  ]);
  assert.equal(posted.input.modelId, 'chan-1');
  assert.equal(posted.input.options.duration, 12);
  assert.equal(posted.input.options.aspect, '9:16');
  assert.equal(posted.input.options.resolution, '720p');
  assert.equal(posted.input.fields.steps, composed);
  assert.equal(calls.consents.length, 1);
  assert.equal(calls.consents[0].sourceAssetId, 'video-1');
  assert.deepEqual(calls.actions.map((action) => action.action), ['storyboard', 'generate_shot', 'render']);
  assert.equal(calls.quote.at(-1).videoInputCount, 1);
  assert.equal(calls.quote.at(-1).imageInputCount, 4);
  assert.equal(calls.quote.at(-1).direct, true);
  const resultVideo = await page.locator('section[aria-label="Your remix"] video').getAttribute('src');
  assert.equal(resultVideo, 'http://localhost/result.mp4');
  await page.getByRole('button', { name: 'Add subtitles & captions' }).click();
  assert.equal(await page.evaluate(() => window.openedSubtitles), 'task-1');
  await page.getByRole('button', { name: 'Open in Library' }).first().click();
  assert.equal(await page.evaluate(() => window.openedTask), 'task-1');
  await page.getByRole('heading', { name: 'Recent remixes' }).waitFor();
  await page.locator('aside[aria-label="Summary"]').getByText('Prompt', { exact: true }).first().waitFor();
  assert.ok(await page.locator('aside[aria-label="Summary"]').locator('img[alt^="Reference image"]').count() >= 2, 'Completed recent card should show reference images');
  const storedHistory = await page.evaluate(() => window.localStorage.getItem('aidreamcapes-video-remix-history:site_aidreamcapes:fixture-customer'));
  assert.match(storedHistory ?? '', /task-1/);
  await page.getByRole('button', { name: 'Remix again' }).click();
  await page.waitForFunction(() => !document.querySelector('section[aria-label="Your remix"]'));
  assert.match(await page.getByRole('textbox', { name: 'Describe the changes' }).textContent(), /Replace the product from 0-5s with the product in @img1(?: · product-photo)?\./);
  assert.equal(await page.getByLabel('Timed change 1 description').inputValue(), 'Show @img1 in a close-up.');

  // A provider route outage must show the real reason inline and as a failed
  // recent creation, instead of silently resetting the Generate button.
  failNextShot = true;
  await page.getByRole('button', { name: /^Generate$/ }).click();
  const routeFailure = 'The selected video model is temporarily unavailable. Choose another model or try again later. No credits were charged.';
  await page.getByText(routeFailure).first().waitFor({ timeout: 15000 });
  assert.equal(calls.taskPost.length, 2);
  const aside = page.locator('aside[aria-label="Summary"]');
  await aside.getByText('Failed', { exact: true }).waitFor();
  assert.match(await aside.innerText(), new RegExp(routeFailure.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  await aside.getByText('Prompt', { exact: true }).first().waitFor();
  assert.match(await aside.locator('[title="Reference video"]').first().innerText(), /Video/);
  assert.ok(await aside.locator('img[alt^="Reference image"]').count() >= 2, 'Recent card should show reference image thumbnails');
  await aside.getByRole('button', { name: 'Open in Library' }).waitFor();

  // Library reuse in Ad Clone prefills the prompt, reference video/images and
  // the originating model/settings instead of opening the Home composer.
  await page.goto('http://localhost/fixture?prefill=1');
  await page.getByRole('heading', { name: 'Reference video', exact: true }).waitFor();
  await page.waitForFunction(() => document.querySelector('[role="textbox"][aria-label="Describe the changes"]')?.textContent?.includes('Keep the product color'));
  await page.getByText('@img1 · Image 1').waitFor();
  await page.waitForFunction(() => document.querySelector('[role="combobox"][aria-label="Video model"]')?.textContent?.includes('Seedance 2.5'));
  assert.match(await page.getByRole('combobox', { name: 'Video aspect ratio' }).textContent(), /16:9/);
  assert.match(await page.getByRole('combobox', { name: 'Video duration in seconds' }).textContent(), /10s/);
  await page.getByText('Loaded from Library. Edit the prompt or settings and generate again.').waitFor();
  assert.equal(await page.evaluate(() => window.prefillConsumed), true);
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  console.log('video-remix-workbench smoke OK');
} finally {
  await browser.close();
}
