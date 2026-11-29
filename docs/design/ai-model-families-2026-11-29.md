# AI 模型族（Model Families）整体设计

- 日期：2026-11-29
- 状态：设计稿（P1 已落地，P2–P4 待实施）
- 涉及：工作台视频/图片生成器、DreamOps 「AI 网关」、「AI 工具」站点绑定
- 关联代码：`prisma/schema.prisma`、`src/lib/ai-model-family.ts`、`src/lib/aidreamcapes-workspace/provider.ts`、`src/components/aidreamcapes-workspace/{home-composer,workspace}.tsx`、`src/components/platform/platform-ai-provider-panel.tsx`

---

## 1. 背景与根因

### 1.1 现象

工作台「选择模型」把每个中转模型 ID 当成一个模型展示：

```
seedance-2.0-720p / seedance-2.0-fast / 种子-2.0 / seedance-2.0-bukalian / 种子-2.5
kling-omni-4.0 / wan-3.0 / wan-3.0-pro / gpt-image-2 ×3 条通道 …
```

后台「AI 网关」同样是平铺列表，同族 5 条记录各配一遍时长、分辨率、参考素材与价格。

### 1.2 根因（代码级）

| 层 | 现状 | 位置 |
|---|---|---|
| 数据 | 一行 `PlatformAiProvider` = 一个上游模型 ID，能力与价格挂在行上 | `prisma/schema.prisma` |
| 目录 | provider **1:1** 映射成 `catalog.models[]` | `getWorkspaceCatalog()` → `provider.ts` |
| 展示 | 下拉直接取 `label \|\| model`；别处又用硬编码 `displayModel()` 把名字"猜"成 Seedance / Wan | `home-composer.tsx`、`workspace.tsx` |
| 后台 | 无分组、无对比，同族多行靠肉眼对照 | `platform-ai-provider-panel.tsx` |
| 默认值 | 硬编码通道 ID（`aiprov_aivideosugc_wan1080`、`FIRST_VIDEO_CHANNEL_MODEL_ID`）散落在 4 处 | `home-composer.tsx`、`workspace.tsx` |

结论：**这不是 UI 文案问题，而是缺少「族」这一层聚合**。仅改前端文案会导致"族名重复出现多条""价格对不上通道"。

---

## 2. 目标与非目标

### 2.1 目标

1. 前端模型选择器 **一族一项**，英文族名（`Seedance 2.0`），不出现规格后缀。
2. 规格（比例 / 时长 / 清晰度）作为**选配**，只呈现"正常规格"，不把 `fast / bukalian / 720p` 之类命名噪声当模型。
3. 后台以族为一级对象：族内维护多条通道，能力与价格仍在通道上；族提供默认值与排序。
4. 计费、派发、参考素材上限、协议适配**完全不变**——族只是展示与路由层。
5. 未归组通道对客户不可见，后台可见并标黄提示。

### 2.2 非目标

- 不改中转协议、不改任务队列、不改 `quoteWorkspaceAction` 计价口径。
- 不合并"能力不同"的模型（如 `veo-4-omni` 与 `veo-4-omni-v2v` 仍可分族）。
- 不做多语言族名（英文显示名，中文别名仅用于归组识别）。

---

## 3. 术语

| 术语 | 含义 | 谁看得见 |
|---|---|---|
| **Family（模型族）** | 对客户展示的一个模型，如 `Seedance 2.0` | 前端 + 后台 |
| **Channel（通道）** | 一条 `PlatformAiProvider` 记录，绑定供应商/协议/Key | 仅后台 |
| **Variant（变体名）** | 通道在族内的标注，如 `720p`、`fast`、`bukalian`、`pro` | 仅后台 |
| **Spec（规格）** | 比例 `9:16`、时长 `15s`、清晰度 `720p`，以及参考素材上限等能力 | 前端可选 |

族 = 展示与路由；通道 = 事实来源（能力、价格、协议）；规格 = 选择维度。

---

## 4. 信息架构

### 4.1 前端（工作台）

```
┌ 文字转视频 ─────────────────────────────────────────────┐
│ [提示词输入框]                                          │
│                                                         │
│ 类型 [通用产品视频 ▾]                     预计费用 20 学分 │
│ [Seedance 2.0 ▾] [9:16 ▾] [15s ▾] [720p ▾]  [生成视频 →] │
└─────────────────────────────────────────────────────────┘
   ↑ 族名 + 起价            ↑ 规格三件套（族内并集）
```

- 选项文案：`Seedance 2.0`；有定价时 `Seedance 2.0 · 起 20 学分`；无定价显示 `未定价`。
- 族内全不可用 → 选项置灰、右侧说明 `该模型暂不可用`；不隐藏（用户能看到产品线）。
- 未归组通道 → 永不出现在前端。
- 规格下拉只在"族内至少一条通道支持"时出现；切族后自动收敛到合法组合。

其他三处当前会展示模型名的界面必须同步收敛（否则又冒出原始 ID）：

| 界面 | 位置 | 处理 |
|---|---|---|
| 首页 composer 下拉 | `home-composer.tsx` | 改族 + 规格 |
| 「AI Models」卡片区 | `workspace.tsx:2173` | 每族一张卡（族名、规格摘要、可用状态） |
| 分镜编辑器模型下拉 | `workspace.tsx:2002` | 族 + 该镜头需要的规格（如需要原生语音） |
| 深链 handoff（`modelId`） | `workspace.tsx:732` | 兼容：`modelId` → 解析到所属族并选中 |

### 4.2 后台（DreamOps · AI 网关）

```
AI 网关
[按模型分组]  [全部通道]（保留，排障用）        [+ 新增通道] [归组向导]
──────────────────────────────────────────────────────────────
Seedance 2.0  ByteDance   1/5 通道启用   起 20 分   [编辑组]
  变体：720p · fast · fast(jimeng) · 标准 · bukalian
Seedance 2.5  ByteDance   0/1            未定价     [编辑组]
Wan 3.0       Alibaba     0/2            未定价     [编辑组]
GPT Image 2   OpenAI      0/3            未定价     [编辑组]
其他（未归组） 0 条
──────────────────────────────────────────────────────────────
```

点「编辑组」→ 组详情页：

```
← 返回分组
Seedance 2.0                         [启用] [上移/下移]
key: seedance-2.0  ·  厂商 ByteDance
展示名 [Seedance 2.0]   副标题 [________________]
默认规格 9:16 / 15s / 720p
价格策略 ◉ 继承通道单价  ○ 统一加价 ___%  ○ 固定组价 ___ 分
──────────────────────────────────────────────────────────────
通道（5）                                          [+ 添加通道]
名称            模型 ID                    协议          时长      清晰度   参考素材  单价    优先  状态
seedance-2.0…  seedance-2.0-720p          openai-videos 6/10/15  720p     4/1/0    20 分    P0   启用
…
```

组内通道行完全复用现有行与编辑抽屉（能力、协议、Key、价格不动）。

---

## 5. 数据模型

### 5.1 已落地（P1）

```prisma
model PlatformAiModelGroup {
  id String @id
  key String @unique          // seedance-2.0
  displayName String          // Seedance 2.0
  vendor String?
  subtitle String?
  sortOrder Int @default(100)
  enabled Boolean @default(true)
  defaultAspect String?
  defaultDuration Int?
  defaultResolution String?
  priceMode String @default("inherit")   // inherit | markup | fixed
  priceMarkupPct Int @default(0)
  priceCredits Int?
  providers PlatformAiProvider[]
}

model PlatformAiProvider {
  // …原有字段不动
  groupId String?
  variantLabel String?
  isDefaultVariant Boolean @default(false)
}
```

### 5.2 P2 需要补的字段（设计确认项）

| 变更 | 原因 |
|---|---|
| `PlatformAiModelGroup.providerType` + `@@unique([providerType, key])` | 同一模型名可能同时出现在视频/图片（如 seedream 做图、seedance 做视频），`key` 单列唯一会撞 |
| `PlatformAiModelGroup.description` | 前端选项第二行说明（可选，留空则只显示族名） |
| `PlatformAiProvider.familyOverride`（bool） | 标记"人工锁定归组"，规则重跑时不覆盖 |
| 索引 `(groupId, enabled, priority)` | 目录解析按族取通道 |

迁移仍是纯增量列/索引，可安全在发布时 `prisma migrate deploy`。

### 5.3 不变量

- **能力、价格、协议只存在通道上**；族不得复制这些字段（避免双真相）。
- 一个通道只属于一个族；跨族复用 = 复制通道。
- 删除族只解绑通道（`ON DELETE SET NULL`），不删通道。
- 族的 `enabled=false` 只影响前端展示，不影响后台与历史任务。

---

## 6. 归组规则（已实现，P2 增加人工覆盖）

优先级：**人工锁定 > 别名表 > 规则推导**。

规则链（`src/lib/ai-model-family.ts`，纯函数）：

1. 取 `modelType`（空则回落 `label`）。
2. 厂商前缀剥离：`doubao- / bytedance- / aliyun- / google- / openai- / jimeng- / volcengine-`。
3. 中文别名：`种子-2.0 → seedance-2.0`、`种子-2.5`、`可灵`、`万相`、`海螺`、`即梦`。
4. 版本归一：`seedance-2-0 → seedance-2.0`；`wan3.0 → wan-3.0`。
5. 投递后缀剥离（反复直到稳定）：`-720p/-1080p/-480p/-4k`、`-p10`、`-fast/-speed/-quick/-turbo/-pro/-max/-lite/-plus/-ultra/-mini`、`-快速/-极速`、`-bukalian/-manju/-special/-official/-stable`、`-v2`。被剥掉的部分进入 `variantLabel`。
6. 域名词：仅 `wan*` 剥离 `-video`（`grok-imagine-video` 的 video 是名字的一部分）。
7. 未识别 → `key` 取归一后的整体，`recognized=false`，后台标黄。

稳定性要求：规则只认"命名噪声"，不猜"能力"。`veo-4-omni` / `veo-4-omni-v2v`、`grok-video-3-pro` 与 `-max` 是否合并由人工决定，不由规则擅自合并（P2 人工锁定可覆盖）。

**生产 dry-run 结果（2026-11-29）**：15 条通道 → 8 族，未识别 0，未归组 0。

---

## 7. 后台详细设计

### 7.1 分组列表（P1 只读 → P2 可编辑）

- 卡片信息：族名、厂商、`启用/总通道`、价格区间（`起 20 分（最高 45 分）`）、未识别标记。
- 卡片动作：`编辑组`、`停用族`、`查看通道`（切到全部通道并按族过滤）。
- 顶部：`归组向导`（重新推导 + 人工确认）、未归组通道数提醒。
- 筛选与搜索沿用现有：类型 tab、关键词。

### 7.2 组详情

- 组字段：展示名（英文）、厂商、副标题、排序、启用、默认规格（比例/时长/清晰度）。
- 价格策略（默认 = 继承通道，符合已确认决定）：
  - `inherit`：完全按通道价，组不参与计算。
  - `markup`：`ceil(channelCredits × (1 + pct/100))`，仅用于快速调价，需在预览里展示实际值。
  - `fixed`：整族统一价（与通道价不一致时标黄警告）。
- 通道表：沿用现有行组件；列增加"变体名"（可编辑，仅后台）与"默认通道"单选。
- 校验：族名 2–40 字符；同一 `providerType` 下 `key` 唯一；停用族不影响通道状态；禁止把 `unsupported` 通道设为默认。

### 7.3 归组向导（P2）

1. 扫描全部通道 → 预览 `通道 → 族/变体` 表。
2. 未识别 / 冲突逐条处理（下拉选族或新建族）。
3. 勾选"锁定人工结果"（写 `familyOverride`）。
4. 应用前写入 manifest（`scripts/manifests/ai-model-groups-<date>.json`），应用后回读断言 0 未归组。

### 7.4 「AI 工具」站点绑定页（次级）

`ai-tools-editor.tsx` 的供应商下拉按 `providerType` 过滤后平铺。P2 在同一处提供"按族"视角（只影响管理员操作，不影响客户）；不改站点↔AI App 的绑定语义。

---

## 8. 前端详细设计

### 8.1 目录形状（P3 新增，保留旧字段过渡）

```ts
interface WorkspaceCatalog {
  families: WorkspaceModelFamily[];     // 新增：前端唯一数据源
  models: ModelCapability[];            // 保留：深链/旧客户端/任务回显
  defaultFamilyKey?: string;            // 新增：替代硬编码 wan1080
}

interface WorkspaceModelFamily {
  key: string; displayName: string; vendor?: string;
  available: boolean; reason?: string;
  durations: number[]; aspects: VideoAspect[]; resolutions: string[];
  nativeSpeech: boolean; referenceImageMax: number; videoReferenceMax: number; audioReferenceMax: number;
  fromCredits?: number;                 // 展示用，不参与计费
  channels: string[];                   // 仅内部解析，不渲染
}
```

### 8.2 选择器行为

1. 打开：默认选中 `defaultFamilyKey`，否则第一个可用族。
2. 切换族：规格收敛到该族可用组合；若当前时长/比例不支持，回落到族默认值。
3. 规格变化：只在前端过滤候选，**不发额外请求**；计费以 `quote` 接口返回为准。
4. 提交：请求携带 `{ familyKey, aspect, duration, resolution }`；服务端解析具体通道，并在响应里回传 `providerId`，前端展示"实际扣费通道"仅用于调试面板（不展示给客户）。
5. 深链/草稿：旧的 `modelId` 仍可解析——服务端在 `families` 里找到包含该通道的族，选中该族并锁定该通道为"优先候选"。

### 8.3 可用性与文案

| 情况 | 表现 |
|---|---|
| 族内 ≥1 可用通道 | 正常可选；规格按并集出现 |
| 族内全部禁用/未配置 | 选项置灰，提示"该模型暂不可用"；后台有原因 |
| 选定规格族内无通道 | 该规格项置灰 + 行内说明"该模型暂无 1080p" |
| 族未定价 | 显示"未定价"，不显示假价格 |
| 未归组通道 | 前端完全不出现 |
| 报价失败 | 保留选择，提示"暂时无法报价，请稍后重试"，禁用生成按钮 |

### 8.4 灰度开关

`AI_MODEL_FAMILY_PICKER=1`（服务端环境变量）：

- `0`（默认）：前端走旧 `models[]`，行为与今天完全一致。
- `1`：`families` 生效，`models[]` 仅用于回显与深链。
- 回滚 = 关开关（无需回滚数据库），符合"变更可逆"要求。

### 8.5 移动端

沿现有 composer 布局：族选择器占一整行，三个规格下拉换行等宽；下拉面板最大高度 40vh，族多时内部滚动。

---

## 9. 解析与计费（服务端权威）

```
resolveChannel(familyKey, providerType, specs, requirements):
  candidates = providers
    .filter(p => p.groupId == family(groupKey) && p.enabled && p.configured)
    .filter(p => p.durations 覆盖 specs.duration)
    .filter(p => p.aspects    含 specs.aspect)
    .filter(p => p.resolutions 含 specs.resolution)
    .filter(p => requirements.nativeSpeech ? p.nativeSpeech : true)
  order by:
    preferred desc, isDefaultVariant desc, priority asc, unitCredits asc, updatedAt desc
  return first | undefined
```

- `quoteWorkspaceAction` 与 `submitShotGeneration` 都调用同一个 `resolveChannel`，保证"看到的价格 = 实际扣费"。
- 组级 `markup/fixed` 若启用，在通道单价之上统一应用，并在 `priceBinding` 里带上策略版本，避免同任务价格漂移。
- 任务记录新增 `familyKey`（仅分析用），派发键仍是 `providerId`。
- 竞态：报价 → 提交之间通道被禁用时，提交返回 `workspace_channel_unavailable`，前端提示重选；不静默换通道。

**当前实现的安全边界**：P3 之前前端仍传 `modelId`，服务端行为不变；P3 上线后 `familyKey` 优先、`modelId` 兜底。

---

## 10. 迁移、灰度与回滚

| 阶段 | 动作 | 回滚 |
|---|---|---|
| 迁移 | 纯增量 DDL（新表 + 3 列 + 索引），发布时自动 `migrate deploy` | 停用族即可，无需删表 |
| 归组 | 脚本 dry-run → 人工确认 → `--apply`，manifest 记录前后值 | 用 manifest 还原 `groupId/variantLabel`，或删组（通道自动解绑） |
| 后台 | 先上只读分组视图（P1） | 切回"全部通道"tab |
| 前端 | 开关 `AI_MODEL_FAMILY_PICKER=1` 灰度 | 关开关即回到旧列表 |
| 数据 | 能力/价格/协议零改动 | 天然无影响 |

发布纪律：与现有流程一致——同一 host 单会话发布、先 precheck、失败不切 `current`。

---

## 11. 验收标准

**功能**

1. 前端下拉项数 = 可用族数（当前生产 8 族），无任何 `-720p/-fast/bukalian/中文别名` 出现。
2. 选定族 + 规格后，`quote` 返回的学分与后台该通道单价一致（抽样 Seedance 2.0 15s/720p = 20 分）。
3. 禁用族内唯一通道 → 该族显示不可用，规格项全部置灰，不报错。
4. 深链 `?modelId=<旧通道>` 仍能打开并选中对应族。
5. 未归组通道在前端 0 出现，后台 100% 可见。

**数据**

6. `PlatformAiProvider` 中 `modelType` 非空的通道 100% 有 `groupId`。
7. 每族恰好 1 个 `isDefaultVariant`（`3/3` 的 GPT Image 2 也成立）。
8. 能力/价格/协议/启停字段在归组前后逐字段相等（manifest diff 为空）。

**回归**

9. 旧 composer（开关=0）行为不变：下拉文案、默认通道、计价与今天一致。
10. 分镜编辑器、AI Models 卡片、handoff 深链、任务详情回显全部走族名且无原始 ID。
11. `tsc`、`eslint`、现有发布 smoke 全绿。

---

## 12. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 同族通道能力不一致 | 选了族但规格组合无通道 | 规格取并集 + 选中后置灰 + 服务端兜底提示，不静默降级 |
| 同族价差大 | "起价"与实付不一致的客诉 | 界面用"起 X 分"，实付以 `quote` 为准；组卡片显示价格区间 |
| 误合并不同模型 | 生成结果与预期不符 | 规则只剥离命名噪声；pro/max/v2v 等由人工决定；P2 锁定覆盖 |
| 通道全部禁用 | 族不可用 | 前端置灰并给原因；后台族卡片红点提示 |
| 组级加价算错 | 多收/少收 | 默认 inherit；启用 markup/fixed 时预览实际价并写入 `priceBinding` |
| 归组脚本误写 | 数据错乱 | dry-run + manifest + 事务 + 回读断言 + 可逆 |
| 前端灰度未回滚 | 用户看到空列表 | 开关默认 0；`families` 为空时自动回落 `models[]` |
| 旧深链/草稿 | 无法续作 | `modelId` 兼容解析 |
| 后台误删族 | 通道丢失入口 | `ON DELETE SET NULL` + 二次确认 |

---

## 13. 排期（文件级）

| 阶段 | 内容 | 主要文件 | 工作量 |
|---|---|---|---|
| **P1（已完成）** | 表 + 规则 + 脚本 + 后台只读分组 | `schema.prisma`、`ai-model-family.ts`、`group-ai-model-families.mjs`、`platform-ai-provider-panel.tsx` | 0.5 天 |
| **P2（1.5–2 天）** | 组 CRUD API（`/api/platform/ai-model-groups`）、组详情、归组向导、价格策略、providerType 复合唯一、`familyOverride` | 新增路由 + `platform-ai-provider-panel.tsx`、`platform-store.ts` | 1.5–2 天 |
| **P3（2 天）** | `families` 目录、`resolveChannel`、开关、三处前端界面、深链兼容、报价联动 | `provider.ts`、`types.ts`、`home-composer.tsx`、`workspace.tsx`、`api.ts` | 2 天 |
| **P4（0.5 天）** | 旧视图降级为排障入口、文档、验收脚本、灰度观察 | 同 P3 + `scripts/` | 0.5 天 |

依赖：P2 与 P3 可并行（P3 的目录推导不依赖组编辑，读规则即可）；P3 上线依赖 P1 迁移已在目标环境执行。

---

## 14. 待确认（3 项，均给了推荐值）

| # | 问题 | 推荐 |
|---|---|---|
| 1 | `GPT 3.5 / 5.5 / 5.6` 是否合并为一个 `GPT` 族？ | 保持分开（版本跨度大、能力差异明显），仅共享 `vendor=OpenAI` |
| 2 | 族副标题（选项第二行，如"最适合口播带货"）是否需要？ | 先留空字段，P2 再填；不影响结构 |
| 3 | 组级加价（markup/fixed）是否真的需要？ | 保留字段但默认关闭；确认"继承通道"就足够了可以只读展示 |

---

## 15. 与既有规范的关系

- 公开前端文案边界：族名是产品信息，不是内部说明；`variantLabel`（fast/bukalian）**只在后台出现**。
- 站点隔离：全部改动只涉及平台/工作台（`site_aidreamcapes` 与平台后台），不触碰 MyDreamShoots 的页面、导航与报价。
- 发布：内容与代码分离；本设计的数据库变更均为增量，可随代码发布一起 `migrate deploy`。
