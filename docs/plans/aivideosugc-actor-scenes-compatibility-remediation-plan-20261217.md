# AI Actors 多场景改造兼容整改方案

- 日期：2026-12-17
- 站点：`site_aidreamcapes` / `www.aivideosugc.com`
- 范围：工作台 AI Actors 选择、演员详情弹层、多场景数据兼容、生成链路、公共 `/ai-actors` 目录与详情页
- 目标：在不破坏已上线演员功能、既有 URL、配音试听、任务数据和 SEO 收录的前提下，支持一个演员拥有多个场景形象（Actor Look / Scene），并补齐场景浏览与选择体验。

## 1. 背景与目标

当前每个内置演员只有 1 张肖像、1 个场景，工作台选择页只显示 `Women · 20s · Indoor` 这类单值信息，点击 `Use` 直接按 `actorId` 进入创建流程。

后续一个演员会拥有多个场景形象（例如同一演员的客厅沙发、厨房、公园三个造型）。需要做到：

1. **场景可见**：卡片、详情弹层、公共详情页都能体现演员的场景情况及场景数量。
2. **场景可选**：进入详情弹层后可在多个场景形象间切换预览，并带着选中场景创建视频/图片。
3. **生成正确**：生成链路使用用户选中的场景形象作为演员参考图，而不是永远使用默认肖像。
4. **老功能零回归**：53 个内置演员、用户自有演员、AI Twin、AI Clone、AI Multi、Batch、任务编辑、配音快照、公共 SEO 页面等已对接功能必须保持兼容。
5. **渐进上线**：先兼容单场景数据并上线弹层；再给试点演员补充多场景内容；不一次性迁移全部 53 个演员。

## 2. 现有演员链路盘点

### 2.1 数据源

| 位置 | 当前作用 | 多场景改造注意点 |
|---|---|---|
| `scripts/data/aidreamcapes-site-v2/content/ai-actors.json` | 53 个演员的源数据（`actor_cards`） | 保留现有字段作为默认场景兼容字段，新增可选多场景数据 |
| `src/lib/aidreamcapes-workspace/actors.json` | 工作台运行目录，由 `scripts/build-aidreamcapes-ugc-actor-catalog.mjs` 生成 | 保留 53 个 `actorId`、现有顶层 `scene/imageUrl/style/description/action/ambient/portraitPrompt`，新增 `scenes[]` |
| `LivePage /ai-actors` 的 `contentJson.sections.v2_main.settings.data.actors` | 公共目录卡片、工作台内置演员肖像来源 | 当前按 `actors[].image.src` 与 `actors.json` 的 `imageUrl` 合并；改造后按 actor 合并多场景图片并继续校验资源路径 |
| `LivePage /ai-actors/{men,women}/<name>` | 公共演员详情页（对外扁平地址 `/ai-actors/<name>`） | 增加可选 `scenes[]`，现有字段继续保留给旧页面/脚本 |
| `scripts/lib/aidreamcapes-actor-directory.mjs` | 生成公共 AI Actors 目录、分类页、详情页、导航和 OG 数据 | 保留所有现有页面 ID/URL；场景分组逻辑要避免同一演员重复出现或漏页 |
| `AidreamcapesWorkspaceActor.data` | 用户自有演员（`actorId` 以 `custom-` 开头） | 旧数据无 `scenes[]` 时自动补一个默认场景；不改变私有归属与删除保护 |

### 2.2 工作台入口与选择组件

| 入口 / 组件 | 当前行为 | 已有对接 |
|---|---|---|
| `/app/create/presenters` → `PresentersLibrary` | Built-in / My actors 两个 Tab；卡片有头像、`gender · age · scene`、音色标签、`Use`、自有演员删除按钮 | `onUse` 跳到 `video` 并设置 `composerActorId`；`onCreate` 创建自有演员 |
| `/app/create/ai-actors`（`view=actors`）与 Actor Studio | 演员选择/预览、配音试听、`Use this presenter`/`Use in a video` | `presenterStudioEnabled`、`avatarSelectionId`、`task.input.actorId` 更新、创建演员表单 |
| `modal === "actors"` 的 `renderActors(...)` | 编辑器内换演员/换头像；区分 `selectable` 与非 `selectable` | `updateInput({ actorId })`、`avatarSelectionId`、`startAvatarVideo` |
| `PresenterPicker`（HomeComposer、AI Multi） | 弹窗单选演员，按 Built-in / My actors 分组；显示头像、名字、`gender · age` | 视频/图片 composer 选择演员；AI Multi 添加 cast；图片模式把演员肖像加入参考图 |
| 公共详情页 CTA | `WorkspaceEntryLink href="/app/create/ai-actors"` + `entry={actorWorkspaceEntry(actor)}` | `WorkspaceEntryTransfer.query.actor` 验证后传入 `initialActorId` |
| `workspace.tsx` / `home-composer.tsx` | `composerActorId`、`avatarSelectionId`、`multiCastIds`、`videoReferenceUrls` 中的人工追加演员图 | 演员图同时参与参考图预算、`@actorname` 提及解析、提示词与生成 |

### 2.3 生成与任务链路

- `TaskInput` 当前只有 `actorId` 和 `castActorIds`，无场景字段。
- `validateTaskInput` 校验演员存在、音色语言、`needsActor` 场景要求与 AI Multi 引用预算。
- `createTask` / `batch.ts` 基于 `input.actorId` 生成 `voiceSnapshot`；`PATCH /tasks/[taskId]` 在 `actorId` 变化时重算 `voiceSnapshot`。
- `pipeline.ts` 的 `referencePool` 固定 `pool.actor = [actor.imageUrl]`；`compileShot` 使用演员 `identityPrompt` 与 `voiceSnapshot`。
- `provider.ts` 的演员+产品合成参考图固定取 `actor.imageUrl`；`assetIdForReference` 目前按 `candidate.imageUrl === args.url` 找演员，并以 `workspace-actor-${actorId}.${extension}` 作为资产缓存 key。
- `asset-contracts.ts` 的 `isBuiltinActorCatalogReference` 只匹配演员顶层 `imageUrl` 或声音路径。
- `assertOwnedImages` 校验内置演员时比较 `selectedActor.imageUrl === builtin.imageUrl`，并校验故事板中的 actor 引用。
- `features.ts` 的 `actor_replacement` 目前只接受 `replacementActorId`。
- AI Multi 当前用 `castActorIds`，并把 `videoReferenceUrls` 中演员 `imageUrl` 与产品参考图一起传入；`home-composer.tsx` 的 `actorPortraitUrls`、`actors` mention 列表都按 `actor.imageUrl` 识别。

### 2.4 公共页面与 SEO

- `src/components/storefront/aidreamcapes-v2/page.tsx`：
  - `V2ActorCard` 结构：`id / name / style / scene / age / gender / use / category / image / href`。
  - `ActorDirectoryPage` 按 `actorScenes` 分组，每组标题下渲染演员卡。
  - `ActorCategoryPage`（`/ai-actors/scene/<scene>`、性别、年龄分类）使用同一套 `V2ActorCard`。
  - `ActorDetailPage`（对外 `/ai-actors/<name>`，存储行 `/ai-actors/{men|women}/<name>` 经扁平投影）显示单头像、facts、sample line、pilot 内容、CTA。
- `seo-indexing.ts` 对 `site_aidreamcapes` 将 `/ai-actors/{men|women}/<name>` 重写为 `/ai-actors/<name>` 写入 sitemap；URL 集合不能新增/丢失。
- 当前公共详情页的 `actorWorkspaceEntry` 只传 `{ view: "actors", query: { actor: actor.id } }`。
- `WorkspaceHandoff`（公共 `?actor=` 查询）故意不允许 actor 参数；演员 ID 只通过菜单/详情页的 `WorkspaceEntryLink` + `entry` 传递。

## 3. 改造设计原则

1. **拆概念，不复用旧名**：内部用 `Actor`（身份 + 音色）与 `ActorLook`（场景形象）区分；任务字段用 `actorLookId`，不要使用已有的 `sceneId`（工作台 `sceneId` 已表示视频模板场景，如 `presenter_showcase`）。
2. **旧字段永久镜像默认场景**：所有旧读取方仍可读 `actor.imageUrl / scene / style / description / action / ambient / portraitPrompt`，值等于默认场景（`isDefault`）的对应字段；旧代码无需同时改完。
3. **旧 ID 不变**：53 个内置 `actorId`、所有公共 URL、`custom-*` 自有演员 ID、`voice.voiceId`、`voice.refAudio` 保持不变。
4. **缺省回退**：任何旧输入没有 `actorLookId` 时解析为默认场景；旧任务、旧 Batch、旧屋入口、旧客户端请求都能继续工作。
5. **音色属于演员身份**：`ActorVoiceSnapshot` 仍绑定 `actorId`，不因切换场景形象而改变；只有当 `actorId` 变化时重算 voice snapshot。
6. **公共 SSR 不拉接口**：公共 `/ai-actors` 和详情页所有场景缩略图/主图/文案必须 SSR 输出；切换场景只做本地 DOM 呈现或同页 query，不新增浏览器数据请求。
7. **不新增薄 SEO 页面**：多场景不生成 `/ai-actors/<name>/<scene>` 独立收录页；保持每个演员一个 canonical URL。

## 4. 数据结构与标准化方案

### 4.1 类型设计（`types.ts`）

```ts
export interface ActorLook {
  lookId: string;              // 稳定 ID，例如 "living-room-sofa"
  label: string;               // 卡片/弹层展示名，例如 "Living Room Sofa"
  scene: string;               // 用于筛选与公共场景分类，例如 "Living Room"
  imageUrl: string;
  portraitFallbackUrl?: string;
  isDefault?: boolean;
  order: number;
  style?: string;
  description?: string;
  action?: string;
  ambient?: string;
  portraitPrompt?: string;
}

export interface ActorAsset {
  // 旧字段全部保留；imageUrl 始终指向默认场景
  actorId: string;
  name: string;
  imageUrl: string;
  gender: ActorGender;
  ageRange: string;
  identityPrompt: string;
  portraitFallbackUrl?: string;
  genderLabel?: string;
  appearance?: string;
  scene?: string;
  style?: string;
  description?: string;
  category?: string;
  talent?: string;
  sampleLine?: string;
  action?: string;
  ambient?: string;
  sourceRef?: string;
  source?: "builtin" | "owned";
  voice: ActorVoice;
  // 新增：标准化后始终至少 1 项
  scenes?: ActorLook[];
}
```

`TaskInput` 增量字段（全部可选，向后兼容）：

```ts
actorId?: string;
actorLookId?: string;        // 单演员场景；缺省=默认场景
castActorIds?: string[];
castActorLookIds?: string[]; // 与 castActorIds 等长，可缺省/空串=对应默认场景
```

> 如不希望新增平行数组，也可使用 `actorLookIds?: Record<string, string>`；推荐实现时二选一并写进解析/校验规范。本文采用 `castActorLookIds?: string[]`，与现有 `castActorIds` 顺序一致，最小改动且现有客户端不传时无缝回退。

### 4.2 标准化工具（新增 `actor-looks.ts` 或放入 `provider.ts` 可共享模块）

提供纯函数，所有 UI/API/pipeline 都只通过它们解析，不直接猜：

```ts
normalizeActor(actor: ActorAsset): ActorAsset
// 无 scenes 时用顶层 scene/imageUrl/style/... 生成 1 个 isDefault 场景，lookId = actor.actorId
// 有 scenes 时校验唯一 lookId、至少 1 个 isDefault（无则按 order 第一个）

resolveActorLook(actor: ActorAsset, lookId?: string): ActorLook | undefined
// lookId 命中返回对应 look；未传/空返回默认 look；未知 lookId 返回 undefined

resolveActorImage(actor: ActorAsset, lookId?: string): string
// 返回选中的 look.imageUrl；旧数据回落到 actor.imageUrl
```

### 4.3 数据源兼容策略

- **`scripts/data/.../content/ai-actors.json`**：`actor_cards[]` 保留现有 `id/name/age/gender/scene/style/use/action/ambient/talent/ref` 等字段；新增可选 `scenes`（每项含 `look_id/label/scene/action/style/use/image_ref` 等，按实际内容管线约定落地）。暂未加多场景的演员保持原样。
- **`scripts/build-aidreamcapes-ugc-actor-catalog.mjs`**：从 `actor_cards` 生成 `actors.json` 时：
  - 输出 `scenes` 数组，至少包含由现有 card 生成的默认项，默认项 `lookId` 推荐使用原 `actorId`（保证旧入口 `actorId` 语义完全一致），`label` 使用现有 `scene` 值，`isDefault: true`，`order: 0`；
  - 同时继续输出原有顶层字段，且取默认场景值；
  - 保留 `version` / `count: 53` / 唯一 `actorId` 校验；不要改 `actorId` 命名。
- **`src/lib/aidreamcapes-workspace/provider.ts` 的 `getWorkspaceActors`**：
  - 扫描 LivePage `/ai-actors` 的 `actors[]` 时，不再只记录每 actor 一张图；读取 `actor.scenes[]`，每个场景收集 `lookId + image.src + fallback`，并校验每个资源路径仍在允许的 Aidreamcapes 资源前缀（`/ai-image-generation/actors/...webp` 或现有 `/assets/sites/site_aidreamcapes/...` 规则；新目录扩展须显式更新正则与测试）；
  - 合并 `actors.json` 的身份/音色与 LivePage 的场景列表；对尚未配置多场景的旧行，继续执行现有 1 个默认肖像匹配校验，对已有 `scenes` 的行校验每个 `lookId` 都有资源；
  - 保持 `getWorkspaceActors` 输出 `ActorAsset` 兼容：`imageUrl` 依然填默认场景图，`scenes` 附加多场景列表；保留 `portraitFallbackUrl` 默认场景 fallback，并为每个 look 计算 `portraitFallbackUrl`（由 catalog 响应补充）。
- **`GET /api/sites/[siteId]/aivideosugc/actors` 与 `GET /catalog`**：
  - 返回前统一 `normalizeActor`，并给每个 look 补 `portraitFallbackUrl = aidreamcapesV2ResponsivePosterSrc(look.imageUrl)`；
  - 旧客户端只读 `actor.imageUrl` 仍得到默认图。
- **Owned actors（My actors）**：
  - `POST /actors` 创建的自有演员继续按原逻辑存单张 `imageUrl`。读取时 `normalizeActor` 自动生成默认 `scenes[0]`（`lookId = actor.actorId` 或 `"default"`，建议 `actorId` 以保持简单）；响应可选带 `scenes`。
  - `twin/register` 创建的演示者同样自动标准化为单场景。
  - `assertOwnedImages`：对自有演员校验 `imageUrl` 仍是当前用户拥有的预览 URL；新 look 图片同样走 `findOwnedPreview(url)`，不能因为多场景绕过私有归属。
  - `deleteActor` 继续按 `actorId` 检测任务引用；JSON 里新增 `scenes` 不影响现有 `%actorId%` 检查，但需保证删除/更新逻辑不误判或漏判。
- **既有演员图片资产路径与生成脚本**：
  - `generate-aidreamcapes-ugc-actor-images.mjs` / `migrate-aidreamcapes-static-media.mjs` 现有断言“每个 actorId 一张 `{actorId}.webp`”要保留默认场景路径不变；多场景扩展文件名约定如 `{actorId}-{lookId}.webp` 并同步校验脚本。
  - 注意 `provider.assetIdForReference` 当前缓存 key 为 `workspace-actor-${actorId}.${extension}`；多场景图不能共用这个 key（会导致取回默认肖像）。默认场景沿用旧 key 保持兼容，非默认场景使用带 `lookId` 的独立 key 或按源文件名生成稳定 key；素材标签/文件名同样带 look 标识。

## 5. 现有功能逐项兼容清单

### 5.1 工作台 AI Actors 选择页 `/app/create/presenters`

- `PresentersLibrary`：
  - 卡片保留 `actorId` 作为 React key、保留 Built-in / My actors Tab、搜索、删除按钮、`Create actor`。
  - 卡片默认显示默认场景图、`actor.name`、`gender · ageRange · scene`、voice label；新增场景数量提示（`1 scene` / `N scenes`，或参考 UI 的小徽标）。单场景演员视觉尽量不变。
  - 搜索过滤范围扩展为：`actor.name + 所有 scenes.label + scenes.scene + style + description + voice.label + category`；旧搜索关键词仍能命中。
  - 点击头像/卡片主体打开 **Actor 场景详情弹层**；保留 `Use` 按钮：
    - 单场景：`Use` 仍按默认场景直接进入视频创建，不增加点击步骤；
    - 多场景：`Use` 可直接打开弹层让用户选场景（或默认使用默认场景并在卡片标出默认场景；建议采用前者避免用户误用）。
  - 弹层内切换场景后点击主按钮：调用 `onUse(actor, selectedLook)`（扩展可选第二参数，旧调用 `(actor) => ...` 仍类型兼容）；外层设置 `composerActorId` + 新状态 `composerActorLookId`，再导航 `video`。
- 详情弹层（对齐参考图）：
  - 桌面两栏：左侧 9:16 大图，`★ Default` 默认标记、左右切换按钮、底部 `[scene label] · 1 / N`；右侧演员名 + 标签（沿用现有字段：category/gender/age/style/scene 等，不新增没有数据的族裔字段）、`Scenes · N` 缩略图网格（选中描边、默认星标、label）、简介展开/收起、语音信息与 `<audio>` 试听、底部固定 `Use this actor`。
  - 支持键盘 Esc 关闭、左右键切换、焦点管理、移动端全屏/底部按钮。
  - 切换场景不请求新数据；`useState<activeLookId>` 初始为默认/当前选中场景。
  - 可选 URL query 同步：`?actor=<actorId>&actorLook=<lookId>`，刷新/返回时可恢复弹层与场景；仅本地 state/history，不改变服务端协议。默认旧链接无 look 参数回退默认场景。
- 单场景兼容：N=1 时左右箭头禁用或隐藏（仍显示 `1 / 1`），缩略图区可只展示 1 张，保持视觉稳定。

### 5.2 Actor Studio（`view=actors` / `/app/create/ai-actors`）与任务演员替换

- `renderActors(...)` 渲染卡片、`Use this presenter` / `Use in a video` 按钮时，用 `resolveActorLook` 显示当前选择场景图；选中条件从只看 `actorId` 扩展为 `actorId + selectedLookId` 匹配。
- `task` 已存在时切换演员或场景：`updateInput` 同时写入 `actorId`（变化时）与 `actorLookId`；若只切换场景（同一演员），不重建 voice snapshot，但要标记 `storyboardStale` 并按现有规则使旧 composite 失效（服务端/客户端都应触发重新准备演员参考图，旧 shot 的 `refImgs.actor` 不得继续沿用旧场景图）。
- `selectable` 非任务模式（Studio 预选 presenter）使用 `avatarSelectionId + avatarSelectionLookId`；`startAvatarVideo(item, look?)` 同样传递 look。
- `createActor` 表单提交仍按现有 payload（无 look）创建自有演员；服务端返回的 actor 带可选默认 scenes，前端 `normalizeActor` 接入即可，表单不需要强制多图上传。
- 删除演员：保持现有 `actor_in_use` 保护；缺失场景的旧任务回退默认场景，不因新增字段导致 `used` 检测失败。

### 5.3 `PresenterPicker` / HomeComposer / 直接视频 composer

- `PresenterPicker` 卡片增加场景数量；选择演员时为单场景直接回传 `(actor, defaultLook)`，为多场景可在弹层/内部选场景后回传 `(actor, look)`。`onSelect` 类型扩展可选第二参数，保持旧调用兼容。
- `HomeComposer`：
  - props 增加可选 `presenterLookId` / `presenterLook`；`presenter` 仍传 actor 对象，展示缩略图与 `@mention` 引用时用 `resolveActorImage(presenter, presenterLookId)`；
  - `onContinue` 选择对象扩展 `actorLookId`；`HomeComposerVideoSelection` 新增可选 `actorLookId`，旧调用不传即默认场景；
  - 图片模式 `addActorPhoto` 及 `imageInput.assetUrls` 中演员图替换逻辑必须用选中 look 图；替换 presenter 时清理旧 look 图，避免残留参考图；
  - `actorPortraitUrls` 集合应包含所有可能 look 图或当前选中 look 图（含 fallback），避免 actors 同时作为普通图片 mention 重复出现；
  - `referenceList` 的 `actors` mention `url` 改为选中 look 图；
  - 在 `workspace.tsx` 的 `composerInput(selected, preset)` 中：若 `selected.needsActor` 且有 `actorId`，写入 `input.actorLookId = preset?.actorLookId ?? composerActorLookId || undefined`（仅当存在非空时写字段）；兼容旧 preset 只带 `actorId`，自动默认场景。

### 5.4 AI Multi（`view=multi`）

AI Multi 现在维护 `multiCastIds`、把每位演员默认图放入 `videoReferenceUrls`、并限制 reference budget。多场景兼容方案：

- 状态增加 `multiCastLookIds`（与 `multiCastIds` 平行）或 `Map<actorId, lookId>`；初始添加 cast 时默认场景，后续可允许为每个 cast 换场景。
- 解析 cast actor 时使用 `resolveActorLook(actor, lookId)`；reference budget 与 `videoReferenceUrls` 里使用所选 look 图，移除 cast 时清理对应 look 图。
- `composerInput` 写入 `input.castActorIds = multiCastIds`（原样）和 `input.castActorLookIds = multiCastIds.map(...)`（可选；空值用 `""` 或省略以表示默认，保持接口简单）。
- `@actorname` mention 列表用 look 图；`home-composer.tsx` 的 `actorPortraitUrls`/`actors` 同步改成基于 look 解析。
- 后端 `validateTaskInput` 校验 `castActorLookIds` 长度/IDs（若传入），未知 look 返回明确错误；`referencePool`/生成对 cast actor 的引用解析要使用每个 cast 的 look（注意当前 `referencePool` 仅把 single `actor` 放为 actor 引用，cast actors 实际通过 `videoReferenceUrls` 提交，改造需保持原有多 cast 传图语义，不改变已有多演员生成行为）。

### 5.5 AI Twin / AI Clone / Associative Asset Contracts

- `twin/register` 创建自有演员：返回 actor 兼容旧字段，`source: "owned"`；`normalizeActor` 提供单默认 look。`applyActorToComposer` 和 `startCloneImage` 取图时使用 `resolveActorImage(actor)`（默认场景）；旧 actor 单图行为不变。
- `clones.ts` 的 `custom-` 前缀校验、`bindCloneJobActor`、voice twin 权限流程只依赖 `actorId`，不改动；自有演员额外 `scenes` 不得影响 consent/job 数据库字段。
- `asset-contracts.ts`：
  - `isBuiltinActorCatalogReference(url, kind, actors)` 对 image 校验改为：收集所有 actor 的顶层 `imageUrl` 与 `scenes[].imageUrl`（保留现有允许路径正则），对 audio 保持 `voice.refAudio` 校验；
  - `assertOwnedImages` 对内置演员校验时，比较/允许的演员图必须基于 `resolveActorLook(selectedActor, input.actorLookId).imageUrl` 与 `builtin` 对应 look 图；禁止客户端伪造图片 URL。对 owned actor 校验对应 look 图属于该用户资产。
  - `provider.assetIdForReference` 中 `imageActor = actors.find(candidate => candidate.imageUrl === args.url)` 要改为匹配所有 look；缓存 key/文件名纳入 look 标识，防止多场景共用同一客户资产。
- `scripts/aidreamcapes-workspace/smoke-*` 中读取 actors.json 并构造测试 actor/task 的脚本，需保持 fixture `imageUrl` 与默认 look 一致；若测试直接构造无 `scenes` 的 mock ActorAsset，`normalizeActor` 必须兼容。

### 5.6 任务、Batch、Features、Voice

- **TaskInput / parseInput / validateTaskInput**：
  - `parseInput` 接受 `actorLookId`（string，长度/格式限制与 `actorId` 同级，如 max 2048 或更严格 `^[a-z0-9][a-z0-9-]{0,80}$`）与可选 `castActorLookIds`（数组、长度上限与 cast 一致），未传不写入字段。
  - `validateTaskInput`：
    - 若提供 `actorLookId` 且 `schema.needsActor`：必须能解析到对应 actor 的 look；未提供回退默认场景；未知 look 返回新错误码（如 `workspace_actor_look_invalid` 或沿用既有参数错误语义）；
    - `castActorLookIds` 若非空必须与 `castActorIds` 等长且每个属于对应 cast actor；
    - 旧请求（无 look 字段）完全走原分支，不产生新校验失败。
- **createTask / createBatchDrafts / PATCH /tasks/[taskId]**：
  - `voiceSnapshot` 仍仅基于 `actorId`（`createActorVoiceSnapshot(actors.find(actorId))`）；`actorLookId` 只影响生成参考图与显示，不改变音色。
  - PATCH：`input.actorId !== previousInput.actorId` 时重算 voiceSnapshot；`input.actorLookId` 单独变化时保留 voiceSnapshot，但记录 input 变更、`storyboardStale`、使旧 composite/已生成引用失效（确保新场景图生效）；旧任务缺 lookId 与默认场景视为等价，不触发无意义 stale。
- **Batch**：
  - `BatchInputItem` 复用 `TaskInput`；`batch.ts` 创建时正常透传 `actorLookId/castActorLookIds`，voiceSnapshot 逻辑不变；旧批次无字段默认场景。
- **features `actor_replacement`**：
  - 保留 `replacementActorId` 必填校验；新增可选 `replacementActorLookId`（未来换演员同时换场景时可传），未传默认场景；如果仅同一 actor 不同 look 的替换需求，沿用新可选项校验，不破坏现有请求 exactKeys 错误契约（更新允许键列表并补测试）。
- **`deleteActor`**：当前按任务 `data::text LIKE %actorId%` 检测使用；新增字段不改变 actorId 出现位置，保持原行为，并补测已选 look 的演员仍不可误删。

### 5.7 公共 `/ai-actors` 目录、分类页、详情页与入口

- **`V2ActorCard`** 扩展可选 `scenes?: V2ActorScene[]`（`id/label/scene/image/...`），老数据无 `scenes` 时用原 `scene/image` 构造单默认场景。
- **目录 `/ai-actors`**：
  - 保持 31 个场景分组与现有 53 个演员卡片结构；默认只按默认场景分组，每个演员只出现 1 次，避免多场景造成重复卡片/重复 link。
  - 搜索/筛选 `Scene` 包括所有 `actor.scenes[].scene`；`Gender/Age/Best for` 继续按演员级字段。
  - 卡片可显示场景数（如 `3 scenes`），并提供进入演员详情页的链接（沿用 `/ai-actors/<name>`）。
- **分类页** `/ai-actors/scene/<scene>`、性别、年龄页：按“演员包含该 scene 任一 look”纳入；仍每个演员至多 1 张卡。
- **详情页 `/ai-actors/<name>`**：
  - 保留现有 canonical（扁平 URL）、现有 facts / style / use / sample line / pilot 内容；
  - 增加多场景选择区：默认 SSR 输出默认场景大图、默认标记、`场景 · 1/N`、所有场景缩略图及 label，以及每个场景的隐藏/可切换数据；不新增客户端数据请求。交互可以通过同页 query `?actorLook=<lookId>`（服务端按 query 选择初始 look，canonical 仍固定无 query）或小型客户端本地 DOM 切换实现；推荐 query 方案以保持无 JS 也可用、SSR 完整。
  - 更新 CTA `actorWorkspaceEntry(actor, selectedLook)`：`entry.query` 增加 `actorLook`（默认场景时可不加或加默认值，建议始终带以便多场景），保持 `href="/app/create/ai-actors"` 与 `view: "actors"` 不变。
- **入口传输 `entry-transfer.ts`**：
  - `allowedKeys` 增加 `actorLook`（或 `look`），值校验 `^[a-z0-9][a-z0-9-]{0,80}$`（与 lookId 约定一致）；
  - `WorkspaceEntryTransfer` 类型无需破坏现有字段；`workspaceEntryTarget` 透传；`readWorkspaceEntry` 校验新字段格式与长度；
  - `WorkspaceHandoff` 仍禁止公开 URL `?actor=`，继续只走 entry cookie/data 属性；新增 `actorLook` 只出现在被验证的 transfer query，不破坏现有 handoff 安全测试。
- **`lib/aidreamcapes-workspace/page.tsx`**：
  - 增加 `const initialActorLookId = transfer?.query.actorLook ...`；
  - 传给 `AidreamcapesWorkspace`；`key` 至少包含 `initialActorId`（如需要切换场景重新挂载，也可包含 `initialActorLookId`，但避免旧无 look 链接 key 变化）；
  - `AidreamcapesWorkspace` 接收 `initialActorLookId`，在 `avatarSelectionId` 初始化时同步设置当前场景；`composerActorLookId` 初始为空按默认处理。
- **内容生成链路**：`scripts/lib/aidreamcapes-actor-directory.mjs`：
  - `detailContent` 当前依赖单个 `actor.scene/talent/use`；改造为把 `actor.scenes` 映射进详情数据并保留默认场景文案；`relatedChips`/`sceneSiblings` 仍按默认场景或同场景演员生成，避免文案重复和 URL 变更；
  - `groupBy(actors, actor.scene)` 及各 `sceneContent` 需按多场景包含关系计算 actor 列表，但保持现有 31 个场景页 URL 与页面 ID 不变；
  - `ogEntries` 仍取默认演员图；`withAidreamcapesActorDirectorySource` 唯一性校验保持不变。
- **SEO 约束**：
  - 不改 `seo-indexing.ts` 的 actor 扁平路径规则；sitemap 中 `/ai-actors/<name>` 数量/URL 保持不变；
  - 多场景参数 query 不写入 canonical/sitemap；详情页 `scenes` 全部 SSR 输出但只使用一个 canonical；更新后跑 `npm run smoke:storefront-sitemap-directory-coverage` 与 actor SEO 相关检查。

## 6. 分阶段实施计划

### 阶段 0：基线保护与测试清单（不改行为）

- 记录当前线上 53 个 actorId、公共 URL、sitemap actor 条目、工作台入口测试基线。
- 盘点现有 smoke 脚本并固定回归命令：

```sh
npm run typecheck
node scripts/smoke-aidreamcapes-actor-voice-assets.mjs
node scripts/smoke-aidreamcapes-readable-media.mjs
node scripts/aidreamcapes-workspace/smoke-asset-contracts.mjs
node scripts/aidreamcapes-workspace/smoke-mock-workflow.mjs
node scripts/aidreamcapes-workspace/smoke-workspace-batch.mjs
node scripts/aidreamcapes-workspace/smoke-navigation.mjs
node scripts/aidreamcapes-workspace/smoke-feature-contracts.mjs
node scripts/aidreamcapes-workspace/smoke-browser-mock.mjs
node scripts/aidreamcapes-workspace/smoke-workspace-modules-browser.mjs
node scripts/aidreamcapes-workspace/smoke-template-browser.mjs
# 以及现有 clone/twin/UI/SEO 针对性 smoke
```

- 确认这些脚本中依赖 `actors.json`、`53`、`actor.imageUrl` 的断言，后续只允许“新增多场景断言”，不允许移除原保证。

### 阶段 1：数据兼容层 + 场景解析工具

- 在 `types.ts` 增加 `ActorLook`、`TaskInput.actorLookId?`、`castActorLookIds?`。
- 新增 `normalizeActor` / `resolveActorLook` / `resolveActorImage` 工具及单元测试：旧单场景、自动默认场景、非法 look、多场景排序/default 归一。
- 修改 `getWorkspaceActors`、`catalogForCustomer`、`GET /actors`、`/catalog`：读取 LivePage `scenes`（无则沿用旧映射校验），返回标准化 actor；保留默认 `imageUrl`。
- `actors.json` 构建脚本支持输出 `scenes` 且 53 个默认项与现有字段一一对应；现有 53 个演员仍只含 1 个场景。
- 修改 `parseInput`、`validateTaskInput`、`createTask`、`batch.ts`、PATCH 兼容解析；旧输入默认回退；新增 `actorLookId` 只入参校验并持久化，但暂不改变生成图（或启用阶段 2 的参考图解析同时保持默认值等价）。
- 完成 API/单元/旧 smoke 回归；该阶段上线后现有功能与视觉应无变化。

### 阶段 2：工作台选择弹层与单/多场景 UI

- 新增复用组件 `ActorSceneDialog`（可置于 `presenters-library.tsx` 旁或独立文件），提供 `actor + looks + selectedLookId + onSelect`。
- 接入 `/app/create/presenters` 卡片（点击打开弹层、场景数量、默认星标、左右箭头、语音试听、Use 回传 look）。
- 接入 `PresenterPicker`、Actor Studio `renderActors`/`startAvatarVideo`、composer 选择回调；维护 `composerActorLookId` 并在 `composerInput` 写入。
- 修改 `home-composer.tsx` 的 actor mention/参考图/图片模式添加逻辑，使用选中 look 图；修改 `workspace.tsx` 的 actor 解析、任务详情引用图、AI Multi 场景映射。
- 修改 `provider.ts` `referencePool`、合成参考图 URL、`assetIdForReference` 查找与缓存 key、`asset-contracts.ts` 多 look 校验、`assertOwnedImages` 校验。
- 增加一个本地/测试 fixture 演员（3 场景）做浏览器与生成链路验证；全部 53 个内置演员仍单场景，显示 `1 scene` / `1 / 1` 与旧行为一致。

### 阶段 3：公共详情页与内容生成升级

- 更新 `V2ActorCard`、`ActorDirectoryPage`、`ActorCategoryPage`、`ActorDetailPage` 支持可选 `scenes`；公共目录无重复卡、分类页按任意 look scene 命中；详情页 SSR 输出场景选择与 selected look 参数。
- 更新 `scripts/lib/aidreamcapes-actor-directory.mjs` 及生成脚本，通过字段级内容 manifest 更新 `/ai-actors` 和演员详情 LivePage（不改 actor 页面 URL/数量）；保留 `scripts/data/.../ai-actors.json` 旧字段。
- 更新 `actorWorkspaceEntry`、`page.tsx`、`entry-transfer.ts`，验证公共详情页 selected look 进入 `/app/create/ai-actors` 时 `initialActorLookId` 正确落到 Actor Studio/任务；旧无 look 详情 CTA 仍工作。
- 校验 sitemap、canonical、JSON-LD（如有）与旧 `/ai-actors/{men,women}/<name>` → `/ai-actors/<name>` 308 重定向均无变化。

### 阶段 4：试点多场景内容与放开

- 选 1 个试点演员补充 2-3 个场景图片/标签/描述（SQL/manifest 走字段级 compare-and-set，不导入快照）；生成新场景图的流程沿用身份参考图并校验与默认图同一人的外观一致性。
- 运行完整回归 + 公网/回环 Playwright/HTML 核验；确认后才批量给其他演员补充场景。
- 后台多场景编辑/上传可作为后续独立阶段，不在第一期强行加入。

## 7. 验收与回归测试矩阵

| 测试项 | 验收点 |
|---|---|
| 内置目录兼容 | `GET /catalog`、`GET /actors` 仍返回 53 个内置演员，`actorId` 集合与现在完全一致；每个旧字段 `imageUrl/scene/style/...` 仍存在且指向默认场景 |
| 旧任务兼容 | 旧任务 JSON 无 `actorLookId` 时打开、编辑、生成正常，默认使用 actors.json 默认图/现有 voiceSnapshot；旧任务 PATCH 不产生错误 stale |
| 旧入口兼容 | 旧公共链接 `/app/create/ai-actors`、`/app/create/presenters`、`?actor=<id>` 入口、WorkspaceEntry 旧 transfer 均仍可用；无 actorLook 字段时默认场景 |
| 新场景选择 | 多场景演员卡片显示 `N scenes`；详情弹层场景缩略图/箭头/主图/`场景 · i/N` 同步；Escape/键盘/移动端正常；单场景 `1 / 1` 不报错 |
| 选择结果传递 | 选择非默认 scene 后进入视频/图片创建，确认 `input.actorId` + `input.actorLookId` 正确提交；composer 预览、mention、图片参考图均为选中场景图 |
| 生成链路 | `referencePool.actor`、`provider` 合成参考图、`assetIdForReference` 缓存 key/资产归属均对应选中 look 图；切换 look 后旧 composite 失效并提示重新准备；同演员切换 look 不改变 voiceSnapshot |
| AI Multi | 多演员添加/移除/预算计算正常；每演员使用各自选定 look 图；`castActorIds` 与 look 字段校验一致；旧客户端不带 cast look 正常 |
| AI Twin / Clone | Twin 注册自有演员、Clone 绑定 `custom-*`、voice consent 与 job 流程不变；自有演员默认 look 图片归属校验通过；删除使用中的演员仍被拒绝 |
| Batch / Features | Batch 创建透传 look 或缺省；`actor_replacement` 旧请求参数契约不回归且新可选字段生效；任务更新 revision/cancel 不回归 |
| 公共页面 SSR/SEO | `/ai-actors` 与 53 个详情页 200；sitemap actor URL 集合与数量不变；canonical 不变；目录无重复卡；详情页场景内容 SSR 完整且切换不发起客户端数据请求 |
| 内容管线 | `build-aidreamcapes-ugc-actor-catalog`、actor images、static media、actor directory 生成脚本校验通过；默认场景图片/文件名保持旧映射 |
| 浏览器冒烟 | `/app/create/presenters`、Actor Studio、composer PresenterPicker、AI Multi、公共详情页入口、Twin/Clone 页面均无 page error / 无控制台 hydration 错误 |

## 8. 风险控制与回滚

- **回滚代码**：阶段 1 先上线“仅兼容层 + 默认值等价”的代码，旧行为不改变；若阶段 2 UI 出问题可回到阶段 1，多场景字段因可选且默认回退不会破坏历史数据。
- **回滚内容**：任何演员多场景内容均通过字段级 compare-and-set manifest 写入，出现问题可生成逆向 manifest 恢复默认字段；不使用快照/历史 publication。
- **严格禁止的捷径**：
  - 不修改 53 个既有 `actorId`、不重命名既有图片路径/voice 资源；
  - 不用 `sceneId` 命名演员场景，避免覆盖视频模板场景含义；
  - 不让公共页面发起客户端拉取演员数据；
  - 不给多场景新建独立 SEO URL 或删除现有 `/ai-actors/*` 页面；
  - 不绕过 `isBuiltinActorCatalogReference` / `assertOwnedImages` 的资产归属校验；
  - 不把多场景内容直接塞进历史 LivePage 快照/整库导入流程。

## 9. 需要确认的默认决策

1. **UI 文案**：面向用户的弹层标题建议用 `Scenes` / `场景`（卡片显示 `1 scene` / `N scenes`），内部字段统一 `lookId` / `actorLookId`。
2. **卡片 `Use` 行为**：单场景保持一次点击直接使用；多场景点击 `Use` 先打开场景详情弹层，用户选定后进入创建。
3. **公共详情页场景切换**：推荐 `?actorLook=<lookId>` 同页 SSR 切换（canonical 固定为 `/ai-actors/<name>`），与工作台入口传递字段一致；如要纯前端无 query 切换，需保持 SSR 输出全部场景内容。
4. **自有演员**：第一阶段仅保证单默认场景 100% 兼容并预留 `scenes[]` schema；自有演员多场景上传放到后续阶段，不阻塞内置演员多场景上线。
