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
transpile('src/lib/aidreamcapes-workspace/types.ts', 'types.js');
transpile('src/lib/aidreamcapes-workspace/catalogs.ts', 'catalogs.js');
transpile('src/lib/aidreamcapes-workspace/capabilities.ts', 'capabilities.js', [['@/lib/types', './types.js']]);
transpile('src/lib/ai-channel-smart-core.ts', 'smart-core.js');
transpile('src/lib/aidreamcapes-workspace/actor-looks.ts', 'actor-looks.js');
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
  ['@/lib/aidreamcapes-workspace/actor-looks', './actor-looks.js']
]);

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
  onOpenSubtitles: (taskId) => { window.openedSubtitles = taskId; }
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
  nativeSpeech: false, audioReference: false, referenceImageMax: 4, videoReferenceMax: 10, audioReferenceMax: 0,
  firstFrame: false, lastFrame: false, multiReference: true, features: { output4k: false, videoExtension: false, actorReplacement: false, advancedShotTools: false }
};
const family = {
  key: 'seedance-2-5', displayName: 'Seedance 2.5', available: true,
  durations: channel.durations, durationMode: channel.durationMode, minDuration: 4, maxDuration: 30,
  aspects: channel.aspects, resolutions: channel.resolutions, nativeSpeech: false,
  referenceImageMax: 4, videoReferenceMax: 10, audioReferenceMax: 0, channels: ['chan-1']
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
  }], models: [channel], families: [family], familyPickerEnabled: true, defaultFamilyKey: 'seedance-2-5',
  languages: [{ value: 'en', label: 'English' }], aspects: ['9:16', '1:1', '16:9'],
  durations: [{ value: 10, label: '10s', credits: 120, generationAvailable: true }],
  limitations: [], imageReferenceMax: 4
};

let taskState = null;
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
        body: `<!doctype html><meta charset="utf-8"><title>Video remix fixture</title><style>*{box-sizing:border-box}body{margin:0;padding:28px;background:#f4f5f8;font-family:Arial,sans-serif}button,input,textarea,select{font:inherit}${css}</style><div id="app"></div><script>window.guest=${url.searchParams.has('guest')};</script><script>${bundle.replaceAll('</script', '<\\/script')}</script>`
      });
    }
    if (url.pathname === '/result.mp4') return route.fulfill({ status: 200, contentType: 'video/mp4', body: Buffer.from('') });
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
        taskState = {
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
  const videoInput = page.locator('input[type=file][accept*="video"]');
  await videoInput.setInputFiles({ name: 'reference.mp4', mimeType: 'video/mp4', buffer: Buffer.from('fixture') });
  await page.locator('video').first().waitFor();
  await page.evaluate(() => { document.querySelector('video')?.dispatchEvent(new Event('loadedmetadata')); });
  await page.waitForFunction(() => document.body.innerText.includes('12.4s'));
  await page.getByLabel('Describe the changes').fill('Replace the product from 0-5s with the product in @img1.');
  // Timed editor: only the valid composed prompt reaches quote/task.
  await page.getByRole('button', { name: '+ Add timed change' }).click();
  await page.getByLabel('Timed change 1 start second').fill('6');
  await page.getByLabel('Timed change 1 end second').fill('10');
  await page.getByLabel('Timed change 1 description').fill('Show @img1 in a close-up.');
  // Presenter library picker adds the actor portrait as @img1.
  await page.getByLabel(/Or add a presenter from the library/).selectOption('actor-1');
  await page.getByText('@img1 · Maya').waitFor();
  await page.getByRole('checkbox').check();
  await page.getByText('Estimated cost: 120 credits').waitFor();
  const composed = 'Replace the product from 0-5s with the product in @img1.\nFrom 6s to 10s: Show @img1 in a close-up.';
  await page.getByRole('button', { name: /Generate remix/ }).click();
  await page.getByRole('heading', { name: 'Your remix' }).waitFor();
  assert.equal(calls.taskPost.length, 1);
  const posted = calls.taskPost[0];
  assert.equal(posted.sceneId, 'process_demo');
  assert.equal(posted.input.direct, true);
  assert.equal(posted.input.creativeDirection, composed);
  assert.deepEqual(posted.input.referenceVideos, [`${prefix}/assets/video-1/download`]);
  assert.deepEqual(posted.input.images.productImages, [actorImage]);
  assert.equal(posted.input.modelId, 'chan-1');
  assert.equal(posted.input.options.duration, 12);
  assert.equal(posted.input.options.aspect, '9:16');
  assert.equal(posted.input.options.resolution, '720p');
  assert.equal(posted.input.fields.steps, composed);
  assert.equal(calls.consents.length, 1);
  assert.equal(calls.consents[0].sourceAssetId, 'video-1');
  assert.deepEqual(calls.actions.map((action) => action.action), ['storyboard', 'generate_shot', 'render']);
  assert.equal(calls.quote.at(-1).videoInputCount, 1);
  assert.equal(calls.quote.at(-1).imageInputCount, 1);
  assert.equal(calls.quote.at(-1).direct, true);
  const resultVideo = await page.locator('section[aria-label="Your remix"] video').getAttribute('src');
  assert.equal(resultVideo, 'http://localhost/result.mp4');
  await page.getByRole('button', { name: 'Add subtitles & captions' }).click();
  assert.equal(await page.evaluate(() => window.openedSubtitles), 'task-1');
  await page.getByRole('button', { name: 'Open in Library' }).click();
  assert.equal(await page.evaluate(() => window.openedTask), 'task-1');
  await page.getByRole('heading', { name: 'Recent remixes' }).waitFor();
  const storedHistory = await page.evaluate(() => window.localStorage.getItem('aidreamcapes-video-remix-history:site_aidreamcapes:fixture-customer'));
  assert.match(storedHistory ?? '', /task-1/);
  await page.getByRole('button', { name: 'Remix again' }).click();
  await page.waitForFunction(() => !document.querySelector('section[aria-label="Your remix"]'));
  assert.equal(await page.getByLabel('Describe the changes').inputValue(), 'Replace the product from 0-5s with the product in @img1.');
  assert.equal(await page.getByLabel('Timed change 1 description').inputValue(), 'Show @img1 in a close-up.');
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  console.log('video-remix-workbench smoke OK');
} finally {
  await browser.close();
}
