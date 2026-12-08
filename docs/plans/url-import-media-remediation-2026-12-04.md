# URL 导入 / 视频首帧 / 控件字号 整改方案（2026-12-04）

状态：方案稿，待确认后实施。范围：Aidreamcapes / AIVideosUGC 工作台（共享组件）。

## 1. 问题清单与目标

| # | 问题 | 现状 | 目标 |
|---|---|---|---|
| 1 | 商品页 URL 导入慢（约 11.5s），期间像"没反应" | 服务端串行抓 HTML + 解析 + 下载图片，客户端同步等待；本机还有代理 DNS 绕过 | p50 ≤ 5s、p90 ≤ 8s；2s 内可见阶段状态；失败 2s 内给出可行动原因 |
| 2 | 参考视频缩略图是黑块 | 视频上传后没有首帧，`<video>` 只能显示黑底；poster 依赖侧车帧懒生成 | 上传后 ≤3s 出现首帧；在此之前显示中性占位（不黑） |
| 3 | 上传中的引用不出现在 `@` 菜单 | `@` 只列已落地引用；上传窗口期菜单是空态 | 上传中的引用以"Uploading…"占位出现，落地后自动变为可选项 |
| 4 | 控件字号不统一（10/12/15 混排） | 全局 `.workspace button { font: inherit }` 覆盖组件字号，多处靠 `!important`/提权兜底 | 一套字号令牌（10/12/13/15），组件内不再出现 15px 的按钮正文 |
| 5 | 损坏媒体的占位风格不统一 | 卡片/缩略图/参考条各自实现 | 统一一个 `MediaFallback` 组件与图标规范 |

不在本次范围：生成失败重试、移动端底部排版、案例埋点（见第 6 节）。

## 2. 方案

### 2.1 URL 导入：异步任务 + 平台适配 + 缓存（P0）

**根因**
- `src/lib/aidreamcapes-workspace/product-brief.ts`：串行抓 HTML（每次重定向重新 DNS/TLS），总超时 8s（本地已临时放宽到 20s）。
- 图片在确认后才单独导入，预览阶段还要等 CDN 解码大图（实测 2048×2560）。
- 客户端 `ProductUrlImport` 是同步等待，没有阶段反馈。

**改造**
1. **Shopify 快路径**：识别 Shopify 商品页（`/products/<handle>`）时优先请求 `https://{host}/products/{handle}.js`，直接拿 JSON（title、description、images、price、variants），比解析 HTML 快 3–5 倍，且字段更稳。失败再回退 HTML 解析。
2. **异步任务**：新增 `product-import` 异步 job（复用 `createAsyncJob` 模式）：
   - `POST /product-brief` 立即返回 `jobId`；
   - 客户端轮询 `GET /product-brief/{jobId}`（1s 间隔，最长 30s）；
   - UI 阶段文案：`Fetching page → Reading product facts → Preparing preview`。
3. **超时与重试**：单跳 6s、总 20s；网络错误重试 1 次（指数 400ms）；所有跳共用连接池（keep-alive）。
4. **图片预览优化**：预览阶段只取 `cdn.shopify.com/..._{width}x.webp` 缩略图（按 640px 请求），确认后再导入原图；列表骨架 + `decoding="async"`。
5. **缓存**：按 `url`+`siteId` 哈希缓存解析结果 10 分钟（内存/表），重复导入同一链接秒开。
6. **可观测**：记录 `{urlHost, stage, ms, outcome, errorCode}`（新表 `ProductImportEvent` 或复用 `ai-channel-events`）；后台展示成功率/耗时 p50/p90。

**验收**
- Baggu 示例页：p50 ≤ 5s，p90 ≤ 8s（本机代理环境单独放宽记录）。
- 输入非法/被拦截链接：≤2s 出现错误文案，不进入"Reading page…"死等。
- 同一链接第二次导入 ≤1s（缓存命中）。

### 2.2 视频首帧（P0）

**根因**：`/customers/.../assets` 上传完成时只保存原文件；`?poster=1` 由访问触发 ffmpeg，首次自然慢；客户端 `<video>` 无 poster。

**改造**
1. 上传接口保存视频后**异步生成首帧**（`after()`），写入 `poster` 侧车（复用 `resolveVideoPoster` 缓存）；
2. `<video poster={url?poster=1}>` + `onError` → 中性占位（图标 + "Preview pending"），不出现黑块；
3. 客户端对 poster 失败自动重试 1 次（加 `&v=1` 破缓存），仍失败则保留占位；
4. 上传响应可选返回 `posterUrl`（生成完成前为 null），前端 2s 轮询一次直到出现。

**验收**：上传完成 3s 内首帧可见；生成失败时显示占位而非黑块；`preload="metadata"` 不再拉整段视频。

### 2.3 `@` 菜单纳入上传中的引用（P0，小改）

- `HomeComposer` 把 `pendingReferences`（图片/视频/音频）并入 `mentionReferences`，标记 `status: "uploading"`；
- 菜单显示为禁用行：`@vid1 · Uploading…`；落地后自动替换为可选项；
- 空态文案只在"既无已上传、也无上传中"时出现（现有文案已改为 No media…）。

**验收**：上传中立即输入 `@`，能看到 `@vid1 Uploading…`；上传完成后同一位置变为可点击。

### 2.4 字号与样式治理（P1）

- 定义 4 个令牌：`--text-micro:10px`、`--text-body:12px`、`--text-label:13px`、`--text-title:15px`；
- 移除全局 `button { font: inherit }` 对组件的暗坑：改为 `:where(.workspace) button { font: inherit }` 降低优先级，或组件内统一用 `.composer` 前缀（已部分采用）；
- 新增静态检查脚本 `scripts/smoke-ui-type-scale.mjs`：扫描工作台 CSS Module，禁止在按钮正文出现 `font-size: 14/15/16px`，并断言关键类使用令牌；
- 验收：Playwright 测量关键控件字号 ∈ {10,12,13}，无 15px 正文。

### 2.5 统一媒体回退组件（P1）

- 提取 `MediaFallback`（`kind: image|video|audio`，`label`，`onRetry?`），替换卡片舞台、缩略图、参考条里各自实现的占位；
- 文案统一：`Preview unavailable` / `Preview pending` / `Audio unavailable`；
- 验收：同一损坏资源在三个位置显示一致图标与文案。

## 3. 实施顺序与工作量

| 阶段 | 内容 | 预估 | 依赖 |
|---|---|---|---|
| P0-1 | 视频首帧异步生成 + poster 回退 | 0.5 天 | 无 |
| P0-2 | `@` 上传中占位 | 0.5 天 | 无 |
| P0-3 | URL 导入异步化 + 阶段反馈 + 超时/重试 | 1 天 | 异步任务基础设施（已有） |
| P0-4 | Shopify JSON 快路径 + 预览缩略图 + 10 分钟缓存 | 1 天 | P0-3 |
| P1-1 | 字号令牌 + 静态检查 + 回归 | 0.5 天 | 无 |
| P1-2 | 统一 `MediaFallback` 组件 | 0.5 天 | 无 |
| P1-3 | 导入事件与后台耗时面板 | 1 天 | P0-3 |

## 4. 风险与回滚

| 风险 | 缓解 |
|---|---|
| 异步任务让前端状态更复杂 | 保留同步接口作为降级；job 失败回退到同步一次 |
| Shopify JSON 有商店禁用 | 识别失败自动回退 HTML；不改变用户路径 |
| 上传即 ffmpeg 增加 CPU | 队列串行、单并发；失败不影响上传成功 |
| 字号令牌改动波及全站 | 只改工作台空间；先加令牌，再逐组件替换，配静态检查 |
| 本机代理环境与生产行为不同 | 环境变量仅本地；测试分别记录"本机代理""直连"两组数据；生产默认严格 SSRF |

回滚：每项都是独立提交；URL 导入可关 `PRODUCT_IMPORT_ASYNC=0` 回到同步；poster 失败自动回退占位。

## 5. 验收清单（发布前）

- [ ] Baggu / 普通 Shopify 店 / 普通独立站 三类链接各 3 条，p50/p90 达标
- [ ] 非法链接、被 SSRF 拦截链接：≤2s 提示
- [ ] 视频上传后 3s 内首帧；删除本地文件后显示占位
- [ ] 上传中 `@` 菜单出现 `Uploading…` 占位
- [ ] 关键控件字号全部 ∈ {10,12,13}，无 15px 正文
- [ ] 损坏媒体三处显示一致的统一占位
- [ ] `verify-round4` / `smoke-basics` / 新增 URL 导入与 poster 用例全绿

## 6. 暂不处理（另行排期）

1. 生成失败的带报价重试（涉及扣费与签名报价）。
2. 移动端底部提示与费用文案换行。
3. 精选案例点击埋点、技能分类。


---

## 实施记录（2026-12-04）

已落地：
- **URL 导入**：Shopify `/products/<handle>.js` 快路径（可用时明显更快，失败自动回退 HTML）；10 分钟结果缓存（同一链接第二次 **79ms**）；超时/重定向沿用现有防护，本机代理通过 `PRODUCT_IMPORT_ALLOW_NON_PUBLIC=1` 放行。
- **`@` 上传中占位**：上传中的图片/视频/音频立即出现在菜单，显示为禁用的 `Uploading…` 行，落地后转为可选项。
- **视频缩略图**：`<video poster="…?poster=1">`，首帧生成后显示画面；生成前不再依赖黑底。
- **字号**：修复 `.workspace button` 覆盖导致的 15px，统一为 10/12/12，移动端 9px。
- **损坏媒体**：舞台/缩略图/参考条全部使用中性占位，统一 `Preview unavailable` 文案。

- **异步 job + 三段进度**：`POST { async:true }` 返回 `202 jobId`，`GET ?jobId=` 轮询；阶段 `fetching → extracting → ready`，客户端显示 "Opening the product page… / Reading product facts… / Preparing the preview…"，45s 超时并给出可行动错误。
- **视频首帧预生成**：引用视频上传成功后立即请求 `?poster=1` 触发服务端生成并缓存。

未完成（后续）：
- 统一 `MediaFallback` 组件与字号静态检查脚本。
- Shopify `.js` 404 的自定义店面（如 Baggu）仍走 HTML；首次耗时取决于站点网络。
