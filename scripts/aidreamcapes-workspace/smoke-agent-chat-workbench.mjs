import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { chromium } from 'playwright';

// Deep regression for the AI Assistant workbench:
// 1. Markdown renderer fuzzing in an isolated child process (a regression in
//    nested inline parsing used to spin forever and crash the browser tab).
// 2. Real browser fixture covering loading rich history, streaming replies,
//    live typewriter updates, conversation title refresh, references, stop,
//    error handling, attachments, prompt skill/refine/copy and import handoff.

const require = createRequire(import.meta.url);
const webpack = require('next/dist/compiled/webpack/webpack');
webpack.init();
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'aidreamcapes-agent-chat-'));
const root = path.resolve('src/components/aidreamcapes-workspace');
const css = fs.readFileSync(path.join(root, 'agent-chat-workbench.module.css'), 'utf8');
const browserCss = css.replace(/:global\(([^)]+)\)/g, '$1');
const classes = Object.fromEntries([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((match) => [match[1], match[1]]));
fs.writeFileSync(path.join(folder, 'chat-styles.js'), `module.exports=${JSON.stringify(classes)}`);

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
transpile('src/lib/aidreamcapes-workspace/types.ts', 'workspace-types.js');
transpile('src/lib/aidreamcapes-workspace/agent-chat-import.ts', 'agent-chat-import.js', [['./types', './workspace-types.js']]);
transpile('src/lib/aidreamcapes-workspace/agent-chat-reply.ts', 'agent-chat-reply.js');
transpile('src/lib/aidreamcapes-workspace/prompt-import-extract.ts', 'prompt-import-extract.js');
transpile(path.join(root, 'agent-chat-message-content.tsx'), 'agent-chat-message-content.js', [
  ['./agent-chat-workbench.module.css', './chat-styles.js'],
  ['@/lib/aidreamcapes-workspace/prompt-import-extract', './prompt-import-extract.js']
]);
transpile(path.join(root, 'agent-chat-workbench.tsx'), 'agent-chat-workbench.js', [
  ['./agent-chat-workbench.module.css', './chat-styles.js'],
  ['@/lib/client-csrf', './csrf.js'],
  ['@/lib/aidreamcapes-workspace/agent-chat-import', './agent-chat-import.js'],
  ['@/lib/aidreamcapes-workspace/agent-chat-reply', './agent-chat-reply.js'],
  ['@/lib/aidreamcapes-workspace/types', './workspace-types.js'],
  ['./agent-chat-message-content', './agent-chat-message-content.js']
]);

// ---------------------------------------------------------------------------
// 1) Isolated markdown fuzz / regression check with a hard timeout.
// ---------------------------------------------------------------------------
fs.writeFileSync(path.join(folder, 'fuzz-runner.js'), [
  "const assert = require('node:assert/strict');",
  "const React = require('react');",
  "const { renderToStaticMarkup } = require('react-dom/server');",
  "const { RichMessageContent, importablePromptFromContent } = require('./agent-chat-message-content.js');",
  "const BT = String.fromCharCode(96);",
  "const render = (text) => renderToStaticMarkup(React.createElement(RichMessageContent, { text }));",
  "const cases = [",
  "  '**你好，我是 __AIVIDEOSUGC AI Assistant__。**',",
  "  '**bold __nested__ bold** and *italic **strong** italic*',",
  "  '***both*** __**both2**__',",
  "  '**unclosed __nested__ still bold',",
  "  '# Heading\\n> quote **bold __x__**\\n- item *a __b__ c*\\n' + BT.repeat(3) + '\\ncode\\n' + BT.repeat(3) + '\\n---',",
  "  '[link](https://example.com) and ' + BT + 'code **not bold**' + BT,",
  "  '*'.repeat(3000),",
  "  '_'.repeat(3000),",
  "  '**'.repeat(1500),",
  "  '__'.repeat(1500),",
  "  BT.repeat(1500),",
  "  'a**b__c*d' + BT + 'e[f](https://x)',",
  "  '**a** __b__ *c* ' + BT + 'd' + BT + ' [e](https://f)',",
  "  '> **__stress__**\\n1. **one __two__**\\n2. *three **four** five*',",
  "  '[' + 'x'.repeat(5000) + '](https://example.com)'",
  "];",
  "for (const text of cases) { const html = render(text); assert.equal(typeof html, 'string'); assert.ok(html.length > 0); }",
  "const chars = '*_' + BT + '[]()#>!- \\nabcxyz你好世界';",
  "let seed = 0x5eed1234;",
  "const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };",
  "for (let index = 0; index < 2500; index += 1) {",
  "  const length = 1 + Math.floor(random() * 600);",
  "  let text = '';",
  "  for (let charIndex = 0; charIndex < length; charIndex += 1) text += chars[Math.floor(random() * chars.length)];",
  "  const html = render(text);",
  "  assert.equal(typeof html, 'string');",
  "}",
  "const imported = importablePromptFromContent('**hello __world__**\\n- item');",
  "assert.equal(imported.includes('**'), false);",
  "const mixed = importablePromptFromContent(['一、合并提示词（直接粘贴）', '', '这是一条中文提示词，只用于解释。', '', '英文版（如果工具对英文更稳）：', '', '30-second vertical 9:16 UGC fashion video. Shot 1 [0-6s]: Lena wears the garment and turns to show the fit.', '', '二、导入顺序', '', '打开 AI Video 粘贴即可'].join('\\n'));",
  "assert.equal(mixed, '30-second vertical 9:16 UGC fashion video. Shot 1 [0-6s]: Lena wears the garment and turns to show the fit.');",
  "assert.equal(mixed.includes('导入顺序'), false);",
  "const reply = require('./agent-chat-reply.js');",
  "const capability = '我能帮你做这些：\\n- 视频创意与脚本\\n- 提示词优化\\n不能做的：直接生成视频或图片、上传文件';",
  "const capView = reply.resolveReplyPresentation(capability, undefined, '你能帮我做什么？');",
  "assert.equal(capView.kind, 'guide');",
  "assert.ok(capView.followUps.length >= 2);",
  "assert.equal(capView.followUps[0].label, '写一个提示词');",
  "const promptText = '# 视频提示词\\n' + BT.repeat(3) + '\\nHook: close-up of a serum bottle.\\nScene 1: creator applies serum, natural light.\\nCamera: handheld push-in.\\nVoiceover: ...\\nAspect ratio: 9:16, 15 seconds\\n' + BT.repeat(3);",
  "assert.equal(reply.classifyAgentReply(promptText), 'prompt');",
  "assert.equal(reply.resolveReplyPresentation(promptText, undefined, '写一个提示词').kind, 'prompt');",
  "const promptMeta = reply.resolveReplyPresentation('done', { promptResult: { prompt: 'p', skillSlug: 's', skillTitle: 'S' } });",
  "assert.equal(promptMeta.kind, 'prompt');",
  "assert.equal(promptMeta.followUps.length, 0);",
  "const extracted = reply.extractFollowUpSuggestions('Here is help.\\n\\n<<FOLLOWUPS>>[{\\\"label\\\":\\\"Write a prompt\\\",\\\"message\\\":\\\"Help me write a video prompt\\\"}]');",
  "assert.equal(extracted.content, 'Here is help.');",
  "assert.equal(extracted.suggestions.length, 1);",
  "assert.equal(extracted.suggestions[0].label, 'Write a prompt');",
  "const fencedMarker = reply.extractFollowUpSuggestions('Guide text\\n<<FOLLOWUPS>>\\n' + BT.repeat(3) + 'json\\n[{\\\"label\\\":\\\"What can you do?\\\",\\\"message\\\":\\\"What can you help me with?\\\"}]\\n' + BT.repeat(3));",
  "assert.equal(fencedMarker.content, 'Guide text');",
  "assert.equal(fencedMarker.suggestions.length, 1);",
  "assert.equal(reply.extractFollowUpSuggestions('Hi <<FOLLOWUPS>>not json').content, 'Hi');",
  "const generatedMeta = reply.buildAssistantReplyMetadata({ content: 'Hello', userContent: 'hi', followUps: extracted.suggestions });",
  "assert.equal(generatedMeta.replyKind, 'chat');",
  "assert.equal(generatedMeta.suggestedReplies[0].label, 'Write a prompt');",
  "const skillMeta = reply.buildAssistantReplyMetadata({ content: 'skill reply', base: { promptResult: { prompt: 'p', skillSlug: 's', skillTitle: 'S' } }, followUps: extracted.suggestions });",
  "assert.equal(skillMeta.replyKind, 'prompt');",
  "assert.equal(skillMeta.suggestedReplies, undefined);",
  "console.log('markdown-fuzz-ok');"
].join('\n'));
const workspaceSource = fs.readFileSync('src/components/aidreamcapes-workspace/workspace.tsx', 'utf8');
const workspaceCss = fs.readFileSync('src/components/aidreamcapes-workspace/workspace.module.css', 'utf8');
assert.match(workspaceSource, /view === "chat" \? styles\.chatMain/, 'chat view must opt into the full-bleed main layout');
assert.match(workspaceCss, /\.main\.chatMain \{[^}]*padding: 0;[^}]*height: calc\(100dvh - 64px\)/s, 'chatMain must remove padding and fill the viewport below the toolbar');
const agentChatSource = fs.readFileSync('src/lib/aidreamcapes-workspace/agent-chat.ts', 'utf8');
assert.match(agentChatSource, /AGENT_CHAT_FOLLOWUP_MARKER/, 'server prompt must request hidden follow-up suggestions');
assert.match(agentChatSource, /extractFollowUpSuggestions\(text\)/, 'server must strip the hidden follow-up marker before emitting replies');
assert.match(agentChatSource, /buildAssistantReplyMetadata\s*\(/, 'server must persist reply kind and follow-ups');
const fuzz = spawnSync(process.execPath, [path.join(folder, 'fuzz-runner.js')], {
  cwd: process.cwd(),
  env: { ...process.env, NODE_PATH: path.resolve('node_modules') },
  encoding: 'utf8',
  timeout: 45_000,
  maxBuffer: 16 * 1024 * 1024
});
assert.equal(fuzz.signal, null, `markdown fuzz timed out or crashed: signal=${fuzz.signal} stderr=${fuzz.stderr}`);
assert.equal(fuzz.status, 0, `markdown fuzz failed: ${fuzz.stderr || fuzz.stdout}`);
assert.match(fuzz.stdout, /markdown-fuzz-ok/);

// ---------------------------------------------------------------------------
// 2) Browser bundle + local fixture server.
// ---------------------------------------------------------------------------
fs.writeFileSync(path.join(folder, 'entry.js'), `
const React = require('react');
const { createRoot } = require('react-dom/client');
const { AgentChatWorkbench } = require('./agent-chat-workbench');
createRoot(document.getElementById('app')).render(React.createElement(AgentChatWorkbench, {
  siteId: 'site_aidreamcapes',
  basePath: '',
  csrfToken: 'fixture-csrf'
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
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

const nowIso = () => new Date().toISOString();
const initialMessages = [
  {
    id: 'm1', role: 'user', content: '你好，你是什么模型？', createdAt: '2026-12-31T06:00:00.000Z'
  },
  {
    id: 'm2', role: 'assistant',
    content: '**你好，我是 AIVIDEOSUGC AI Assistant。**\n\n- 支持 **短剧脚本** 和 __分镜规划__\n- 示例：*访问 [帮助中心](/help) 或查看 \`@img1\`*\n\n> 最后 **__确认__** 一下内容。\n\n\`\`\`\ntext\n\`\`\`',
    createdAt: '2026-12-31T06:00:01.000Z'
  },
  { id: 'm3', role: 'user', content: '你能帮我做什么？', createdAt: '2026-12-31T06:01:00.000Z' },
  {
    id: 'm4', role: 'assistant',
    content: '我能帮你做这些：\n\n- 视频创意与脚本\n- 产品图方向与拍摄角度建议\n- 提示词优化：加细节、去广告感\n- 推广文案与口播稿\n\n不能做的：直接生成视频或图片、上传文件、查看你的素材库或账户数据。',
    createdAt: '2026-12-31T06:01:01.000Z'
  }
];
const stressContent = [
  '# 压力测试',
  '**bold __nested__ bold** and *italic **strong** italic*',
  '__under **bold** under__',
  '***both*** __**both2**__ **unclosed __nested__',
  '> quote **bold __x__**',
  '- item *a __b__ c*',
  '- [link](https://example.com) and `code **not bold**`',
  '```',
  'const x = "**not markdown __inside__**";',
  '```',
  '---',
  '压力测试完成'
].join('\n');
const state = {
  conversations: [
    { id: 'conv-1', title: '你好，你是什么模型？', createdAt: '2026-12-31T06:00:00.000Z', updatedAt: '2026-12-31T06:00:01.000Z', messages: initialMessages },
    { id: 'conv-stress', title: 'Markdown stress', createdAt: '2026-12-30T06:00:00.000Z', updatedAt: '2026-12-30T06:00:01.000Z', messages: [
      { id: 's1', role: 'user', content: '压力测试', createdAt: '2026-12-30T06:00:00.000Z' },
      { id: 's2', role: 'assistant', content: stressContent, createdAt: '2026-12-30T06:00:01.000Z' }
    ] },
    { id: 'conv-prompt', title: 'Prompt sample', createdAt: '2026-12-29T06:00:00.000Z', updatedAt: '2026-12-29T06:00:01.000Z', messages: [
      { id: 'p1', role: 'user', content: '写一个提示词', createdAt: '2026-12-29T06:00:00.000Z' },
      { id: 'p2', role: 'assistant', content: '**视频提示词**\n\n\`\`\`text\nHook: close-up of a skincare serum bottle in morning window light.\nScene 1 (0-4s): creator applies two drops, handheld camera pushes in.\nCamera: soft handheld, slow push-in.\nVoiceover: "My skin drinks this up in seconds."\nAspect ratio: 9:16, 15 seconds.\n\`\`\`', createdAt: '2026-12-29T06:00:01.000Z' }
    ] }
  ],
  nextConversation: 1,
  calls: { messagePosts: [], attachments: 0, created: 0, deleted: [] }
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const findConversation = (id) => state.conversations.find((item) => item.id === id);

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

async function streamReply(req, res, conversation, body) {
  const content = String(body.content ?? '').trim();
  const skillSlug = typeof body.skillSlug === 'string' ? body.skillSlug : '';
  const attachmentIds = Array.isArray(body.attachmentIds) ? body.attachmentIds.filter((id) => typeof id === 'string') : [];
  if (content.includes('TRIGGER_ERROR')) {
    sendJson(res, 500, { error: 'agent_chat_provider_failed' });
    return;
  }
  if (content.includes('SLOW_START')) await sleep(900);
  const userMessage = {
    id: `u-${Date.now()}`, role: 'user', content, createdAt: nowIso(),
    ...(attachmentIds.length ? { attachments: attachmentIds.map((id) => ({ id, kind: 'image', name: 'fixture.png', mimeType: 'image/png', url: '/fixture-image.png' })) } : {})
  };
  conversation.messages.push(userMessage);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  const send = (event) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`); };
  if (content.includes('STREAM_HOLD')) {
    send({ type: 'delta', text: '**正在' });
    res.on('close', () => { if (!res.writableEnded) res.end(); });
    return;
  }
  let reply = '';
  let metadata;
  let references;
  if (content.includes('实时')) {
    reply = '**实时 __更新__ 成功**\n\n- 对话窗口已同步\n- 引用数据已刷新';
    metadata = {
      replyKind: 'guide',
      suggestedReplies: [
        { label: '写一个提示词', message: '帮我写一个视频提示词' },
        { label: '教我写脚本', message: '教我写一个 15 秒视频脚本' }
      ]
    };
    references = [
      { id: 'actor:1', type: 'actor', title: 'Maya', subtitle: 'Skincare · Studio', imageUrl: '/fixture-image.png?i=1', href: '/ai-actors/maya', badge: 'AI Actor', meta: 'English' },
      { id: 'inspiration:2', type: 'inspiration', title: 'Bathroom speaker concert', subtitle: 'Video · Tech & electronics', imageUrl: '/fixture-image.png?i=2', href: '/ai-video-generation/bathroom-speaker', badge: 'Inspiration', meta: '30s' },
      { id: 'inspiration:3', type: 'inspiration', title: 'Ceramic speaker session', subtitle: 'Video · Tech & electronics', imageUrl: '/fixture-image.png?i=3', href: '/ai-video-generation/ceramic-speaker', badge: 'Inspiration', meta: '30s' },
      { id: 'inspiration:4', type: 'inspiration', title: 'Notebook desk setup', subtitle: 'Video · Home & living', imageUrl: '/fixture-image.png?i=4', href: '/ai-video-generation/notebook-desk', badge: 'Inspiration', meta: '30s' },
      { id: 'inspiration:5', type: 'inspiration', title: 'Sunset lamp before & after', subtitle: 'Video · Home & living', imageUrl: '/fixture-image.png?i=5', href: '/ai-video-generation/sunset-lamp', badge: 'Inspiration', meta: '30s' }
    ];
  } else if (typeof body.previousPrompt === 'string' && body.previousPrompt) {
    reply = '已按方向优化完成：**更强开头 __保留原卖点__**。';
  } else if (skillSlug) {
    reply = `已根据 **${skillSlug}** 优化，下面是可以直接使用的提示词。`;
    metadata = {
      skillSlug,
      skillTitle: 'UGC Review',
      promptResult: {
        prompt: 'Optimized prompt for a skincare UGC video with a clear opening hook and CTA.',
        skillSlug,
        skillTitle: 'UGC Review',
        suggestions: [{ label: 'Stronger hook', feedback: 'Open with a bold hook' }],
        ...(attachmentIds.length ? { attachmentIds } : {})
      }
    };
  } else {
    reply = `收到：${content}\n\n**处理 __完成__**`;
    metadata = {
      replyKind: 'chat',
      suggestedReplies: [{ label: '写一个提示词', message: '帮我写一个视频提示词' }]
    };
  }
  const chunks = [];
  for (let index = 0; index < reply.length; index += 4) chunks.push(reply.slice(index, index + 4));
  for (const chunk of chunks) {
    send({ type: 'delta', text: chunk });
    await sleep(70);
  }
  const assistantMessage = {
    id: `a-${Date.now()}`, role: 'assistant', content: reply, createdAt: nowIso(),
    ...(references ? { references } : {}),
    ...(metadata ? { metadata } : {})
  };
  conversation.messages.push(assistantMessage);
  if (conversation.title === 'New conversation') {
    if (content.includes('实时')) conversation.title = '实时对话测试';
    else if (content.includes('护肤')) conversation.title = '护肤品脚本';
    else if (content.includes('STREAM_HOLD')) conversation.title = '停止测试';
    else conversation.title = `对话 · ${content.slice(0, 12)}`;
  }
  conversation.updatedAt = nowIso();
  send({ type: 'done', ...(references ? { references } : {}), ...(metadata ? { metadata } : {}) });
  if (!res.writableEnded) res.end();
}

const fixtureHtml = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Agent chat fixture</title><style>
*{box-sizing:border-box}html,body{height:100%}body{margin:0;background:#070a0f;font-family:Inter,Arial,sans-serif}#app{height:100dvh;width:100vw}
button,input,textarea,select{font:inherit}${browserCss}</style><div class="workspace_dark" style="height:100%"><div id="app"></div></div><script>${bundle.replaceAll('</script', '<\\/script')}</script>`;
const handoffHtml = `<!doctype html><meta charset="utf-8"><title>Video composer handoff</title><pre id="handoff"></pre><script>document.getElementById('handoff').textContent = sessionStorage.getItem('aidreamcapes:agent-chat-import:site_aidreamcapes') || 'none';</script>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const pathname = url.pathname;
  try {
    if (pathname === '/fixture') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fixtureHtml);
      return;
    }
    if (pathname === '/app/create/home') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(handoffHtml);
      return;
    }
    if (pathname === '/fixture-image.png') {
      const card = url.searchParams.get('i');
      if (card) {
        const palettes = [
          ['#7c5cff', '#3d2b9e'], ['#53d2c5', '#153f56'], ['#f5b16a', '#7c3d1f'],
          ['#b7d68a', '#334c36'], ['#ff9c63', '#6f2d4a']
        ];
        const [from, to] = palettes[(Number(card) - 1) % palettes.length];
        const label = ['MAYA', 'SPEAKER', 'CERAMIC', 'DESK', 'SUNSET'][(Number(card) - 1) % 5];
        res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
        res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="640" height="640" fill="url(#g)"/><circle cx="460" cy="170" r="150" fill="rgba(255,255,255,.14)"/><rect x="0" y="440" width="640" height="200" fill="rgba(0,0,0,.18)"/><text x="42" y="552" font-family="Arial" font-size="54" font-weight="700" fill="rgba(255,255,255,.88)">${label}</text></svg>`);
      } else {
        res.writeHead(200, { 'Content-Type': 'image/png' });
        res.end(pixel);
      }
      return;
    }
    if (pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    const prefix = '/api/sites/site_aidreamcapes/aivideosugc';
    if (pathname === `${prefix}/prompt-skills`) {
      sendJson(res, 200, { skills: [
        { slug: 'ugc-review', title: 'UGC Review', summary: 'Review and improve a UGC video prompt.', isDefault: true, kind: 'style' },
        { slug: 'stronger-hook', title: 'Stronger Hook', summary: 'Make the opening hook stronger.', kind: 'operation' }
      ] });
      return;
    }
    if (pathname === `${prefix}/chat/attachments` && req.method === 'POST') {
      await readBody(req);
      state.calls.attachments += 1;
      sendJson(res, 201, { attachment: { id: 'att-1', kind: 'image', name: 'fixture.png', mimeType: 'image/png', url: '/fixture-image.png' } });
      return;
    }
    if (pathname === `${prefix}/chat/conversations`) {
      if (req.method === 'GET') {
        const list = [...state.conversations]
          .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
          .map(({ messages: _messages, ...item }) => item);
        sendJson(res, 200, { conversations: list });
        return;
      }
      if (req.method === 'POST') {
        await readBody(req);
        state.calls.created += 1;
        const conversation = { id: `conv-new-${state.nextConversation++}`, title: 'New conversation', createdAt: nowIso(), updatedAt: nowIso(), messages: [] };
        state.conversations.push(conversation);
        const { messages: _messages, ...view } = conversation;
        sendJson(res, 201, { conversation: view });
        return;
      }
    }
    const conversationMatch = pathname.match(new RegExp(`^${prefix}/chat/conversations/([^/]+)$`));
    if (conversationMatch) {
      const conversation = findConversation(decodeURIComponent(conversationMatch[1]));
      if (!conversation) { sendJson(res, 404, { error: 'agent_chat_conversation_not_found' }); return; }
      if (req.method === 'GET') {
        const { messages: _messages, ...view } = conversation;
        sendJson(res, 200, { conversation: view, messages: conversation.messages });
        return;
      }
      if (req.method === 'DELETE') {
        state.calls.deleted.push(conversation.id);
        state.conversations = state.conversations.filter((item) => item.id !== conversation.id);
        sendJson(res, 200, { ok: true });
        return;
      }
    }
    const messageMatch = pathname.match(new RegExp(`^${prefix}/chat/conversations/([^/]+)/messages$`));
    if (messageMatch && req.method === 'POST') {
      const conversation = findConversation(decodeURIComponent(messageMatch[1]));
      if (!conversation) { sendJson(res, 404, { error: 'agent_chat_conversation_not_found' }); return; }
      const raw = await readBody(req);
      const body = JSON.parse(raw);
      state.calls.messagePosts.push(body);
      await streamReply(req, res, conversation, body);
      return;
    }
    sendJson(res, 404, { error: 'fixture_not_found', path: pathname });
  } catch (error) {
    if (!res.headersSent) sendJson(res, 500, { error: String(error?.message ?? error) });
    else if (!res.writableEnded) res.end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const baseUrl = `http://127.0.0.1:${address.port}`;

const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {})
});
const pageErrors = [];
const crashes = [];
const unexpected = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseUrl });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('crash', () => crashes.push('page-crashed'));
  page.on('requestfailed', (request) => {
    const failure = request.failure()?.errorText ?? '';
    if (!failure.includes('ERR_ABORTED')) unexpected.push(`${request.method()} ${request.url()} ${failure}`);
  });

  // Initial conversation with nested Markdown that used to crash the tab.
  await page.goto(`${baseUrl}/fixture`);
  await page.getByRole('button', { name: 'New chat' }).waitFor();
  await page.getByText('确认', { exact: true }).waitFor();
  const initialStrong = await page.locator('[class*="bubbleAssistant"] strong').count();
  assert.ok(initialStrong >= 2, 'nested bold/italic history should render without crashing');
  const input = page.getByLabel('Message the AI assistant');
  assert.equal(await page.getByRole('button', { name: 'Import to video' }).count(), 0, 'capability Q&A must not show prompt import actions');
  assert.equal(await page.getByRole('button', { name: 'Refine prompt' }).count(), 0, 'capability Q&A must not show refine action');
  await page.getByText('你可以这样问', { exact: true }).first().waitFor();
  const fallbackFollowUp = page.getByRole('button', { name: '写一个提示词', exact: true }).last();
  await fallbackFollowUp.waitFor();
  const postsBeforeFollowUp = state.calls.messagePosts.length;
  await fallbackFollowUp.click();
  assert.equal(await input.inputValue(), '帮我写一个视频提示词');
  assert.equal(state.calls.messagePosts.length, postsBeforeFollowUp, 'follow-up chips must fill the input without sending');
  assert.equal(await input.evaluate((node) => document.activeElement === node), true, 'follow-up fills the focused editor for editing');
  await input.fill('');
  const shellRect = await page.evaluate(() => {
    const root = document.querySelector('[class*="root"]')?.getBoundingClientRect();
    return { width: root?.width ?? 0, height: root?.height ?? 0, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight };
  });
  assert.ok(shellRect.width >= shellRect.viewportWidth - 1, 'chat workbench fills the full width');
  assert.ok(shellRect.height >= shellRect.viewportHeight - 1, 'chat workbench fills the full height');

  // Desktop sidebar collapse/expand: hides the conversation list, exposes an
  // expand control in the chat header, widens the pane, and remembers the choice.
  const collapseButton = page.getByRole('button', { name: 'Collapse conversations' });
  await collapseButton.waitFor();
  await collapseButton.click();
  await page.waitForFunction(() => {
    const node = document.querySelector('aside[class*="sidebar"]');
    return !node || getComputedStyle(node).display === 'none';
  });
  const expandButton = page.getByRole('button', { name: 'Expand conversations' });
  await expandButton.waitFor();
  assert.equal(await collapseButton.isVisible(), false, 'collapse control hides with the sidebar');
  assert.equal(await page.evaluate(() => localStorage.getItem('aidreamcapes:agent-chat-sidebar-collapsed:site_aidreamcapes')), '1', 'collapsed state is stored');
  const collapsedMetrics = await page.evaluate(() => {
    const root = document.querySelector('[class*="root"]')?.getBoundingClientRect();
    const pane = document.querySelector('section[class*="pane"]')?.getBoundingClientRect();
    return { rootWidth: root?.width ?? 0, paneWidth: pane?.width ?? 0 };
  });
  assert.ok(collapsedMetrics.paneWidth >= collapsedMetrics.rootWidth - 1, 'collapsed sidebar gives the full width to the conversation pane');
  if (process.env.SMOKE_COLLAPSED_SCREENSHOT) await page.screenshot({ path: process.env.SMOKE_COLLAPSED_SCREENSHOT });
  await page.reload();
  await page.getByRole('button', { name: 'Expand conversations' }).waitFor();
  await page.waitForFunction(() => {
    const node = document.querySelector('aside[class*="sidebar"]');
    return !node || getComputedStyle(node).display === 'none';
  });
  await page.getByRole('button', { name: 'Expand conversations' }).click();
  await collapseButton.waitFor();
  await page.waitForFunction(() => {
    const node = document.querySelector('aside[class*="sidebar"]');
    return node && getComputedStyle(node).display !== 'none';
  });
  assert.equal(await expandButton.isVisible(), false, 'expand control hides after expanding');
  assert.equal(await page.evaluate(() => localStorage.getItem('aidreamcapes:agent-chat-sidebar-collapsed:site_aidreamcapes')), '0', 'expanded state is stored');
  await page.getByText('确认', { exact: true }).waitFor();

  // Opening the stress conversation must stay responsive and finish rendering.
  const startedStress = Date.now();
  await page.getByRole('button', { name: 'Markdown stress', exact: true }).click();
  await page.getByText('压力测试完成').waitFor();
  assert.ok(Date.now() - startedStress < 5000, 'stress history should render quickly');
  assert.ok((await page.locator('[class*="bubbleAssistant"]').last().textContent()).includes('压力测试完成'));

  // A finished prompt reply (even without structured metadata) keeps the
  // prompt action bar: Copy / Import to video / Refine prompt.
  await page.getByRole('button', { name: 'Prompt sample', exact: true }).click();
  await page.getByRole('button', { name: 'Import to video', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Refine prompt', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Copy', exact: true }).waitFor();

  // Real-time streaming new chat: user bubble immediately, partial assistant
  // while Stop is still visible, complete rich reply + references + title refresh.
  await page.getByRole('button', { name: 'New chat' }).click();
  await page.getByRole('heading', { name: 'AI Assistant' }).waitFor();
  await input.fill('测试实时回复');
  await input.press('Enter');
  await page.getByText('测试实时回复', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor();
  await page.waitForFunction(() => {
    const bubbles = [...document.querySelectorAll('[class*="bubbleAssistant"]')];
    const last = bubbles[bubbles.length - 1];
    const stopVisible = [...document.querySelectorAll('button')].some((button) => button.textContent?.trim() === 'Stop');
    return Boolean(last && last.textContent?.includes('实时') && !last.textContent?.includes('引用数据已刷新') && stopVisible);
  });
  await page.getByText('引用数据已刷新').waitFor();
  await page.getByRole('button', { name: 'Send', exact: true }).waitFor();
  await page.getByText('Maya', { exact: true }).waitFor();
  const liveBubble = page.locator('[class*="bubbleAssistant"]').last();
  const liveHtml = await liveBubble.evaluate((node) => ({ text: node.textContent ?? '', strongs: node.querySelectorAll('strong').length }));
  assert.ok(liveHtml.text.includes('实时') && liveHtml.text.includes('更新'), 'streamed nested markdown should finish rendering');
  assert.equal(liveHtml.text.includes('**'), false, 'streamed reply must not leave raw bold markers');
  assert.equal(liveHtml.text.includes('__'), false, 'streamed reply must not leave raw underscore markers');
  assert.ok(liveHtml.strongs >= 2, 'streamed nested formatting should render as rich text');
  await page.getByRole('button', { name: '实时对话测试', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Import to video' }).count(), 0, 'general reply must not show import action');
  assert.equal(await page.getByRole('button', { name: 'Refine prompt' }).count(), 0, 'general reply must not show refine action');
  await page.getByRole('button', { name: '教我写脚本', exact: true }).waitFor();
  const serverFollowUp = page.getByRole('button', { name: '写一个提示词', exact: true }).last();
  const postsBeforeServerFollowUp = state.calls.messagePosts.length;
  await serverFollowUp.click();
  assert.equal(await input.inputValue(), '帮我写一个视频提示词');
  assert.equal(state.calls.messagePosts.length, postsBeforeServerFollowUp, 'server-provided follow-up must only prefill input');
  await input.fill('');
  const gridMetrics = await page.locator('[class*="referenceGrid"]').evaluate((node) => {
    const columns = getComputedStyle(node).gridTemplateColumns.split(' ').filter(Boolean).length;
    const cards = [...node.querySelectorAll('[class*="referenceCard"]')];
    const first = cards[0];
    const media = first?.querySelector('[class*="referenceMedia"]');
    const cardRect = first?.getBoundingClientRect();
    const mediaRect = media?.getBoundingClientRect();
    return { columns, count: cards.length, cardWidth: cardRect?.width ?? 0, mediaRatio: mediaRect && mediaRect.height ? mediaRect.width / mediaRect.height : 0 };
  });
  assert.equal(gridMetrics.columns, 3, 'desktop reference grid must be three large cards wide');
  assert.equal(gridMetrics.count, 5, 'reference fixture should render all five cards');
  assert.ok(gridMetrics.cardWidth >= 240, `reference cards should be large (got ${gridMetrics.cardWidth}px)`);
  assert.ok(Math.abs(gridMetrics.mediaRatio - 1) < 0.05, 'reference media must keep its 1:1 aspect ratio');
  if (process.env.SMOKE_SCREENSHOT) {
    await page.locator('[class*="stream"]').evaluate((node) => { node.scrollTop = node.scrollHeight; });
    await page.waitForTimeout(150);
    await page.screenshot({ path: process.env.SMOKE_SCREENSHOT });
  }

  // Waiting for a slow reply shows exactly one loading indicator inside the
  // pending assistant message (no duplicate floating typing hint).
  await page.getByRole('button', { name: 'New chat' }).click();
  await page.getByRole('heading', { name: 'AI Assistant' }).waitFor();
  await page.getByRole('button', { name: 'Send', exact: true }).waitFor();
  await input.fill('SLOW_START 测试等待态');
  await input.press('Enter');
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll('[class*="typingRow"]').length === 1);
  const loadingIndicators = await page.evaluate(() => ({
    typingRows: document.querySelectorAll('[class*="typingRow"]').length,
    dotGroups: document.querySelectorAll('[class*="dots"]').length,
    floatingHints: document.querySelectorAll('[class*="streamHint"]').length,
    hintAvatars: document.querySelectorAll('[class*="hintAvatar"]').length
  }));
  assert.deepEqual(loadingIndicators, { typingRows: 1, dotGroups: 1, floatingHints: 0, hintAvatars: 0 }, 'streaming must show a single loading indicator');
  if (process.env.SMOKE_LOADING_SCREENSHOT) await page.screenshot({ path: process.env.SMOKE_LOADING_SCREENSHOT });
  await page.getByRole('button', { name: 'Send', exact: true }).waitFor();

  // Stop must abort a held stream and return the composer to Send.
  await page.getByRole('button', { name: 'New chat' }).click();
  await page.getByRole('heading', { name: 'AI Assistant' }).waitFor();
  await page.getByRole('button', { name: 'Send', exact: true }).waitFor();
  await input.fill('STREAM_HOLD');
  await input.press('Enter');
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor();
  await page.getByText('正在', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('button', { name: 'Send', exact: true }).waitFor();

  // Provider failure must surface an error banner and keep the UI usable.
  await input.fill('TRIGGER_ERROR');
  await input.press('Enter');
  await page.getByRole('alert').filter({ hasText: "assistant couldn't finish this reply" }).waitFor();
  await page.getByRole('button', { name: 'Send', exact: true }).waitFor();

  // Attachment upload + skill selection + prompt card + refine + copy + import.
  await page.getByRole('button', { name: 'New chat' }).click();
  await page.getByRole('heading', { name: 'AI Assistant' }).waitFor();
  await page.getByRole('button', { name: 'Send', exact: true }).waitFor();
  await page.locator('input[type=file][accept*="image"]').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: pixel });
  await page.getByText('fixture.png', { exact: true }).first().waitFor();
  assert.equal(state.calls.attachments, 1);
  await page.getByRole('button', { name: 'Select skill' }).click();
  await page.getByRole('option', { name: /UGC Review/ }).click();
  assert.match(await page.getByRole('button', { name: 'UGC Review', exact: true }).textContent(), /UGC Review/);
  await input.fill('做一条护肤品广告');
  await input.press('Enter');
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor();
  await page.getByText('Optimized prompt', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Send', exact: true }).waitFor();
  const skillPost = state.calls.messagePosts.at(-1);
  assert.equal(skillPost.skillSlug, 'ugc-review');
  assert.deepEqual(skillPost.attachmentIds, ['att-1']);

  // Refine shows suggestions in the composer, fills the main input when one is
  // clicked, then the next Send submits previousPrompt + feedback.
  await page.getByRole('button', { name: 'Refine prompt' }).first().click();
  await page.getByText('Refining prompt', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Stronger hook', exact: true }).click();
  assert.equal(await input.inputValue(), 'Open with a bold hook');
  await input.fill('让开头更有冲击力');
  const composerMetrics = await input.evaluate((node) => {
    node.focus();
    const style = getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth, borderTopWidth: style.borderTopWidth, height: rect.height };
  });
  assert.ok(composerMetrics.outlineStyle === 'none' || parseFloat(composerMetrics.outlineWidth) === 0, 'composer textarea must not draw a native focus box');
  assert.equal(parseFloat(composerMetrics.borderTopWidth), 0, 'composer textarea must stay borderless');
  assert.ok(composerMetrics.height >= 60, `refine input should be roomy (got ${composerMetrics.height}px)`);
  if (process.env.SMOKE_REFINE_SCREENSHOT) {
    await page.locator('[class*="stream"]').evaluate((node) => { node.scrollTop = node.scrollHeight; });
    await page.waitForTimeout(120);
    await page.screenshot({ path: process.env.SMOKE_REFINE_SCREENSHOT });
  }
  const beforeRefine = state.calls.messagePosts.length;
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  for (let attempt = 0; attempt < 100 && state.calls.messagePosts.length === beforeRefine; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await page.waitForFunction(() => ![...document.querySelectorAll('button')].some((button) => button.textContent?.trim() === 'Stop'));
  assert.equal(state.calls.messagePosts.length, beforeRefine + 1);
  const refinePost = state.calls.messagePosts.at(-1);
  assert.equal(refinePost.feedback, '让开头更有冲击力');
  assert.match(refinePost.previousPrompt, /Optimized prompt for a skincare UGC video/);
  assert.equal(refinePost.skillSlug, 'ugc-review');
  await page.getByText(/更强开头/).waitFor();

  // Copy returns the full optimized prompt.
  const promptCard = page.locator('[class*="promptCard"]').first();
  await promptCard.waitFor();
  await promptCard.locator('../..').getByRole('button', { name: /^Copy$/ }).click();
  await page.getByRole('button', { name: 'Copied' }).first().waitFor();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(clipboard, /Optimized prompt for a skincare UGC video/);

  // Import to video writes the handoff and navigates to the composer.
  await promptCard.locator('../..').getByRole('button', { name: 'Import to video' }).click();
  await page.waitForURL('**/app/create/home');
  const handoff = JSON.parse(await page.locator('#handoff').textContent());
  assert.match(handoff.prompt, /Optimized prompt for a skincare UGC video/);
  assert.equal(handoff.skillSlug, 'ugc-review');

  // Mobile: the conversation list is an overlay drawer scoped to the chat
  // workbench, and selecting/closing it restores the full-width pane.
  const mobileErrors = [];
  const mobileCrashes = [];
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mobilePage = await mobileContext.newPage();
  mobilePage.setDefaultTimeout(15_000);
  mobilePage.on('pageerror', (error) => mobileErrors.push(error.message));
  mobilePage.on('crash', () => mobileCrashes.push('page-crashed'));
  await mobilePage.goto(`${baseUrl}/fixture`);
  await mobilePage.getByRole('button', { name: 'Open conversations' }).waitFor();
  await mobilePage.getByLabel('Message the AI assistant').waitFor();
  assert.equal(await mobilePage.getByRole('button', { name: 'Collapse conversations' }).isVisible(), false, 'desktop collapse control is hidden on mobile');
  const sidebar = mobilePage.locator('aside[class*="sidebar"]');
  const drawerState = () => sidebar.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const rootRect = node.parentElement?.getBoundingClientRect();
    return { left: rect.left, right: rect.right, rootLeft: rootRect?.left ?? 0 };
  });
  const waitDrawerClosed = () => mobilePage.waitForFunction(() => {
    const node = document.querySelector('aside[class*="sidebar"]');
    if (!node) return false;
    const rootRect = node.parentElement?.getBoundingClientRect();
    return node.getBoundingClientRect().right <= (rootRect?.left ?? 0) + 1;
  });
  const waitDrawerOpen = () => mobilePage.waitForFunction(() => {
    const node = document.querySelector('aside[class*="sidebar"]');
    if (!node) return false;
    const rootRect = node.parentElement?.getBoundingClientRect();
    return node.getBoundingClientRect().left >= (rootRect?.left ?? 0) - 1;
  });
  await waitDrawerClosed();
  const closedState = await drawerState();
  assert.ok(closedState.right <= closedState.rootLeft + 1, 'mobile sidebar starts off-canvas');
  await mobilePage.getByRole('button', { name: 'Open conversations' }).click();
  await waitDrawerOpen();
  const openState = await drawerState();
  assert.ok(openState.left >= openState.rootLeft - 1, 'drawer opens inside the chat workbench');
  if (process.env.SMOKE_MOBILE_SCREENSHOT) await mobilePage.screenshot({ path: process.env.SMOKE_MOBILE_SCREENSHOT });
  await mobilePage.getByRole('button', { name: 'Markdown stress', exact: true }).click();
  await mobilePage.getByRole('heading', { name: 'Markdown stress', exact: true }).waitFor();
  await waitDrawerClosed();
  await mobilePage.getByRole('button', { name: 'Open conversations' }).click();
  await waitDrawerOpen();
  await mobilePage.keyboard.press('Escape');
  await waitDrawerClosed();
  await mobilePage.getByRole('button', { name: 'Open conversations' }).click();
  await waitDrawerOpen();
  const backdrop = mobilePage.locator('[class*="drawerBackdrop"]');
  await backdrop.waitFor();
  await backdrop.click({ position: { x: 330, y: 420 } });
  await waitDrawerClosed();
  await mobileContext.close();
  assert.deepEqual(mobileCrashes, [], 'mobile tab must not crash');
  assert.deepEqual(mobileErrors, [], 'no mobile page errors');

  assert.deepEqual(crashes, [], 'the browser tab must not crash');
  assert.deepEqual(pageErrors, [], 'no uncaught page errors');
  assert.deepEqual(unexpected, [], 'no unexpected request failures');
  console.log('agent-chat-workbench smoke OK');
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
