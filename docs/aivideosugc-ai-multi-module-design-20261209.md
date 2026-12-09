# AI Multi 模块设计方案（多角色交互视频）

- 日期：2026-12-09
- 状态：**设计稿，待站主确认后实施**
- 关联页面：`/site/aidreamcapes/app/create/ai-multi`（当前为占位页）
- 参照页面：UGC Video（`/app/create/home` 的 AI Video / AI Image 标签）

---

## 1. 目标与边界

**一句话定位**：多个 AI 角色 + 一个产品，生成一段"角色之间互相交互"的短视频。

| 维度 | UGC Video（现有） | AI Multi（本设计） |
|---|---|---|
| 角色数量 | 1 个（可选） | **多人（不设固定上限）** |
| 内容形态 | 单人口播/产品展示 | 对话、对唱、采访、反应、开箱互动 |
| 产品 | 可选 1–9 张参考图 | 必选 1–3 张（对话围绕产品） |
| 底层能力 | 单 actor + 参考图 + 提示词 | **复用同一套**：角色肖像进参考图，脚本决定交互 |

**不在本期范围**：多角色口型同步、多人同框的强一致身份、逐角色配音轨混音（这些需要上游能力，见 §8）。

---

## 2. 用户心智（为什么这样设计）

用户脑子里的模型是三步，不需要理解"参考图/参考音频/@mention"这些工程概念：

1. **选人**：这段视频里有谁？（2–3 个角色，可以给每个角色一个身份：主持人 / 顾客 / 专家）
2. **选产品**：他们在聊什么/用什么？
3. **写一句交互**：他们怎么互动？（"两个朋友开箱后互相试戴，最后一起推荐"）

所以页面主线是 **Cast → Product → Script → Options → Generate**，与 UGC Video 的 4 步一致，只是第 1 步从"加照片"升级成"组阵容"。

---

## 3. 页面布局（桌面 ≥1200px）

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ AI Multi                                                                    │
│ Several AI characters, one product, one conversation.                       │
├─────────────────────────────────────────────────────────────────────────────┤
│ ① Cast       ② Product      ③ Script       ④ Options      ⑤ Generate       │
├──────────────────────────────────────────────┬──────────────────────────────┤
│ Cast (2–3)                                   │  Preview                     │
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────────────┐ │  ┌────────────────────────┐  │
│ │ 阿里 │ │ 米拉 │ │      │ │ + Add        │ │  │ 9:16 画布               │  │
│ │ Host │ │ Guest│ │      │ │   character  │ │  │ 角色头像叠层 + 产品缩略 │  │
│ └──────┘ └──────┘ └──────┘ └──────────────┘ │  └────────────────────────┘  │
│                                              │  Interaction style           │
│ Product                                      │  [Dialogue][Duet][Interview] │
│ [Add media] [Import URL]  1/3 photos         │  [Reaction][Unboxing]        │
│                                              │  ──────────────────────────  │
│ Script                                       │  Model  Seedance 2.0    ▾     │
│ ┌──────────────────────────────────────────┐ │  Ratio  9:16            ▾    │
│ │ @阿里 拿着 @产品 转向 @米拉，两人一起…    │ │  Length 15s             ▾    │
│ └──────────────────────────────────────────┘ │  Res    480p            ▾    │
│ Quick start: [Two friends unbox] [Host review]│  Estimated cost: 20 credits  │
│                                              │  [ Generate → ]              │
├──────────────────────────────────────────────┴──────────────────────────────┤
│ Your videos (生成中任务 + 结果卡片，复用 UGC Video 的结果区)                 │
└─────────────────────────────────────────────────────────────────────────────┘
```

移动端：右侧栏折叠到主列底部（Options + Generate 固定吸底），Cast 变成横向滚动条。

---

## 4. 关键交互

### 4.1 Cast（不限人数，受模型参考图容量约束）

**上限规则（站主确认）**：角色数量不设固定上限，真正的天花板是**所选视频模型的参考图数量**（`ModelCapability.referenceImageMax`）；本期不占用音频/视频参考槽位。
可用角色数 = `referenceImageMax − 产品图数量`（至少 1）。

- 入口：`+ Add character` 打开 **多选版** PresenterPicker（现有是单选，新增 `multiple` 模式）。
- 每个角色卡显示：头像（9:16 裁切）、名字、身份标签。
- 身份标签（影响脚本模板，不影响后端）：`Host`（主持人）/ `Guest`（顾客）/ `Expert`（专家）/ `Reviewer`（测评人）。默认按选择顺序给 `Host`、`Guest`。
- 交互：
  - 点击卡片 → 换身份；`×` → 移除。
  - 同一角色不能重复添加（picker 中已选置灰）。
  - 达到模型容量时 `+ Add` 变为提示"当前模型最多 N 个角色"（N 随模型变化）。
- 空态：`Choose at least 2 characters to start`，并给 3 个一键组合（"Two friends"、"Host + customer"、"Expert panel"）直接填阵容 + 脚本。

### 4.2 Product（产品）

- 复用现有 `Add media`（资产库 / 上传 / 演示者）与 `Import URL`。
- 产品**可选**（纯角色对话也允许）；有产品时推荐 1 张，最多按模型剩余参考槽位。
- 产品图与角色肖像共享 `referenceImageMax` 配额，超出时提示"减少角色或产品图"。
- 产品在提示词里自动获得 `@产品` 别名（真实素材名优先，沿用上一批的 @ 命名逻辑）。

### 4.3 Script（脚本）

- 复用 `MentionPrompt`：`@` 菜单同时列出 **角色** 和 **产品图**，分组显示。
- 插入角色时使用真实名字（`@阿里`），底层仍序列化为 `@imgN / @actorN`，保证后端兼容。
- 交互风格 chips（Dialogue / Duet / Interview / Reaction / Unboxing）点击后**追加一段模板句**，不覆盖用户已写内容。
- 字数上限沿用 1000。

### 4.4 Options / 价格

- 与 UGC Video 完全一致：模型（按族）、画幅、时长、分辨率，价格来自 `generation-quote`。
- 多角色不额外计价（P0）；若上游按参考图计价，则按 `imageInputCount` 如实反映（现有公式已支持输入附加费）。

### 4.5 生成与结果

- 复用 UGC Video 的结果区（"Your videos"）：生成中显示进度与预留积分，完成后给下载。
- 失败态：文案区分"上游拒绝（内容/额度）"与"参数不支持"，并保留已填内容。

---

## 5. 状态与文案（英文界面）

| 场景 | 文案 |
|---|---|
| 空阵容 | Choose 2 or 3 characters to start |
| 只选了 1 个 | Add one more character — AI Multi needs at least two. |
| 达到模型容量 | This model supports N references in total (characters + product). |
| 没有产品（可选） | No product attached — the characters will talk on their own. |
| 没有脚本 | Describe how they interact with each other. |
| 未定价模型 | This model doesn't have a price yet. |
| 上游不支持原生语音 | This model has no native voice; the characters won't speak. Pick another model or use captions. |

---

## 6. 数据与接口（P0：不加后端字段）

P0 只做**前端编排 + 现有接口**：

```jsonc
// POST /api/sites/site_aidreamcapes/aivideosugc/generation-quote
{
  "modelId": "aiprov_xxx",
  "duration": 15,
  "aspect": "9:16",
  "resolution": "480p",
  "imageInputCount": 3   // 2 个角色肖像 + 1 张产品图
}
```

- 角色肖像作为参考图依次进入 `images`（顺序 = 阵容顺序），脚本里用 `@imgN` 指代；
- `actorId` 仍传 **Host** 角色（保住现有"原生语音/口型"路径）；
- 其余角色只作为视觉参考 + 脚本角色。

> 代价：P0 的"多角色"本质是"多个参考人像 + 一段交互脚本"，身份一致性弱于单人模式，需要在页面上明确说明（见 §8）。

**P1（需要后端小改）**：

- `TaskInput.castActorIds?: string[]`（1–3），`validateTaskInput` 校验：数量、去重、必须存在、必须支持参考图；
- 服务端把 `castActorIds` 展开为参考图 + 语音快照数组，价格按实际参考图数量计；
- 预算/preview 计划里显示"本模型最多 N 个角色"。

---

## 7. 验收标准（P0）

1. `/app/create/ai-multi` 渲染完整页面，不再是占位。
2. 可选 2–3 个角色（禁止重复、超过 3 个有提示），角色肖像自动进入参考图。
3. 产品图必选，缺产品时 Generate 禁用并给出提示。
4. `@` 菜单同时列出角色与产品，插入后 chip 显示真实名字。
5. 选项与报价与 UGC Video 一致；缺失报价时禁用 Generate 并说明原因。
6. 生成后结果出现在"Your videos"，失败有可读原因。
7. 移动端无横向溢出，Generate 吸底可见。
8. 无 JS 报错；SSR 首屏有内容。

---

## 8. 与 UGC Video 的能力差距（必须如实告知用户）

| 能力 | UGC Video | AI Multi（P0） | 说明 |
|---|---|---|---|
| 角色身份一致性 | 强（单 actor 肖像 + 语音） | 中（多参考图，靠提示词） | 上游未提供多角色一致性约束 |
| 角色语音 | 单角色原生语音 | 仅 Host 有声，其余靠字幕/旁白 | 需上游多轨 TTS |
| 同框人数 | 1 | 1–3（取决于模型参考图上限） | 参考图上限 9，但人物越多越容易串脸 |

页面需在 Cast 区下方放一行浅色说明：
`Multiple characters are generated from reference portraits. Identity consistency depends on the model; keep 2–3 characters for best results.`

---

## 9. 分阶段实施

| 阶段 | 内容 | 依赖 | 预估 |
|---|---|---|---|
| **P0** | 页面结构、多选角色、产品、脚本、选项、报价、结果区、文案 | 仅前端 | 1 天 |
| **P1** | `castActorIds` 契约 + 校验 + 服务端展开 + 预览计划 | 后端小改 | 0.5–1 天 |
| **P2** | 逐角色语音/口型、多角色一致性（需上游能力） | 上游 | 待评估 |

---

## 10. 风险与回滚

- 风险：用户以为"多角色会各自说话"→ 用 §8 的说明与失败文案兜底；P0 不承诺语音。
- 风险：参考图过多导致生成质量下降 → 限制 2–3 个角色、产品 1 张优先。
- 回滚：AI Multi 是独立页面/路由，回滚只需把导航指回占位页，不影响 UGC Video。

---

## 11. 站主已确认（2026-12-09）

1. **角色不设固定上限**：上限由视频模型的参考图数量决定；本期不做音频/视频参考槽位。
2. **产品可选**：纯角色对话与"角色+产品"都支持。
3. **交互风格 5 个**：Dialogue / Duet / Interview / Reaction / Unboxing。
4. **P0 + P1 一起做**：UI 与 `castActorIds` 契约同期上线。
