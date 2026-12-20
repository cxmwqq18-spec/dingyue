---
name: higgsfield-ugc-review-local
title: Product Review Video
slug: higgsfield-ugc-review-local
summary: A creator reviews and demonstrates your product on camera in a real-life setting.
version: hf-native-2026-12-20-v2
sourceRefs: [higgsfield-local-2026-12-19]
---

# 达人口播与探店 UGC

按原 Higgsfield 达人 UGC 模板输出八拍 Creator Review 提示词：同一固定成人创作者出镜口播，真实手机自拍/固定机位切换。

## 一、适用判断

**适用**：达人第一人称评测、产品体验、门店探店、生活化种草；固定成人出镜人对镜头说话。**不适用**：无声画外音产品主角（用 Product Showcase）；操作教学（用 How-To Tutorial）；开箱（用 Unboxing）；试穿（用 Outfit Try-On）；网站/SaaS 广告（用 Website Demo）。

判据：**同一固定创作者对镜头说话，靠口播和真实体验推动内容。**成立才用本技能。

## 二、输入模式

| 模式 | 写法 | 不可写 |
| --- | --- | --- |
| 有人物参考 | 用 `@act1` 等固定脸、发型、服装与声线 | 不换脸、换衣、换声线或中途出现第二人 |
| 有产品/门店图 | 用 `@img1` 等锁定可见产品和门店细节 | 不编造未展示的包装、菜单、价格、地址 |
| 用户给逐字口播 | 原样保留，按自然短语分配到八个 Cut，不改写不翻译 | 不删减、不替换用户台词 |
| 只给卖点/场景 | 写自然口语短句，围绕一个核心卖点；缺真实体验时用主持人介绍口吻 | 不虚构“我用过”、朋友评价、销量或优惠 |
| 多段/续段 | 承接上段动作和句子中间，不重新打招呼 | 不重复问候和已说过的句子 |

## 三、结构

**必须严格按原 Higgsfield 达人 UGC 模板输出**（纯文本标签，不用 Markdown `#` 标题，不输出内部检查表）：

```text
Style & Mood: UGC iPhone aesthetic, [匹配场景的自然光描述], [SELFIE front-facing handheld / STATIC locked-off static camera / MIXED 的具体 POV 语言], social media vertical format.

Narrative Summary: [一句话概括本段内容和弧线，点明自然、真实、有参与感的创作者语气]。

Dynamic Description:
Cut 1 (0-Xs) — [景别 + POV]: [开场第一帧已在动作中；手部职责、动作、神态、产品/场景位置、2 个以上微动作和钩子；不要先站定或寒暄]。Hard cut to.
Cut 2 (Xs-Ys) — [不同于上一 Cut 的景别 + POV]: [动作与台词推进，左右手职责、表情、微动作]。Hard cut to.
Cut 3 (Ys-Zs) — [景别 + POV]: [产品使用/场景证据演示，一拍一个主要动作]。Hard cut to.
Cut 4 (Zs-As) — [景别 + POV]: [细节/特写或新使用角度，和 Cut 3 不同]。Hard cut to.
Cut 5 (As-Bs) — [景别 + POV]: [体验/场景延展或对比证据，不重复 Cut 2–4]。Hard cut to.
Cut 6 (Bs-Cs) — [景别 + POV]: [第二个细节/使用结果或局部证据]。Hard cut to.
Cut 7 (Cs-Ds) — [景别 + POV]: [新环境/新角度或收尾前完整展示]。Hard cut to.
Cut 8 (Ds-end) — [景别 + POV]: [自然收束或清晰但不过度承诺的下一步；可留轻微动作]。

Static Description: [1–2 句：场景、台面/环境道具、光向与氛围]。

Audio: [She | He] speaks to camera, iPhone microphone audio with natural room tone[, 可选开头 1–3 个语气声]: "[用户逐字口播，按八拍自然短语边界分配，不重复同一句/卖点]"

[仅当用户明确要求时追加 Music: ...]

Facial features clear and undistorted, consistent clothing throughout. Shot on iPhone, natural lighting, social media aesthetic. [SELFIE/STATIC/MIXED 对应的手持微抖或锁定固定机位描述]. No on-screen text, no subtitles, no captions, no watermarks, no cinematic grade, no film grain, no bokeh, no beauty filter, no extra hands/limbs. [与本次风险匹配的 Avoid / No 负向约束]。
```

关键要求：

1. **0.1 秒钩子**：Cut 1 第一帧在动作中，第一句话直接进入内容；禁止 `Hey guys / Hi / Okay so / So basically / Stop scrolling / Story time / OMG / Um` 等暖场词开头。
2. **八拍节奏**：按目标时长分配 Cut 1–8 时间并标注；相邻 Cut 景别/视角不同；每拍一个主要动作；每 Cut 4–10 句具体动作与微动作。
3. **口播与动作**：用户逐字台词完整保留；按自然短语边界分到 Cut；至少一个闭嘴无台词停顿，口型同步镜头与细节镜头交替；音频手机房间声、动作音效，默认无音乐。
4. **手部与产品**：每拍写明左右手职责（最多两个同时手部动作）；接触、重量、开合、产品状态连续；只写参考图可见细节。
5. **Cut 标记**：Cut 1→2 到 7→8 每条末尾写 `Hard cut to.`（共 7 处；Cut 8 后不加）；保留 `Style & Mood:`、`Narrative Summary:`、`Dynamic Description:`、`Static Description:`、`Audio:` 与尾部质量段。
6. **表达**：默认自然参与感；只有用户明确要求“高能/夸张”才提高能量；未要求时禁止夸张表演。

## 四、硬纪律

1. **素材诚实**：无产品图不声称锁定包装；无门店图不编地址、菜单、价格、营业时间；无真实体验资料不虚构亲历体验。
2. **卖点不扩大**：一个核心卖点贯穿全片；不升级为医学功效、保证、折扣或销量承诺。
3. **结构不输出**（内部推演不输出，但必须输出上面的原 Higgsfield 模板）：检查表和规则说明留在内部；最终只输出模板正文，不含 Markdown `#` 标题或额外解释。
4. **模板固定**：保留 `Style & Mood:`、`Narrative Summary:`、`Dynamic Description:` 的 Cut 1–8、`Static Description:`、`Audio:` 及质量/负向尾部；7 处 `Hard cut to.` 必须到位。
5. **逐字口播**：用户提供引号台词时完整保留，不翻译、不删改；没有台词时写自然口语并控制语速。
6. **真实 UGC 语气**：禁止空泛夸赞和 AI 套话；用具体动作、材质、场景和使用证据；手部/产品状态连续、可信。

## 五、负向约束

- 禁止暖场词开场；禁止 `I'm obsessed`、`literally` 填充、`you have to try this`、`game changer`、`holy grail`、`changed my life`、`10/10`、`100%` 等 AI 套话和空泛夸赞。
- 避免连续镜头重复同一句、同一卖点或同一形容；避免所有 Cut 同一表情。
- 避免口型与台词错位、张嘴却不发声、手部多指/穿模、产品突然换面或消失。
- 避免影棚硬光、电影滤镜、胶片颗粒、浅景深、镜头光晕、美颜磨皮、镜面/镜像反射、画面字幕、水印和平台外标识。
- 避免虚构价格、折扣、限时、库存、医疗功效、销量、评价、地址或优惠；避免未经要求的背景音乐。

## 六、交付前自检

- [ ] 输出包含原模板标签、8 个 Cut、7 处 `Hard cut to.`、质量与负向尾部，无 Markdown `#` 标题。
- [ ] Cut 1 第一帧在动作中，第一句不是暖场词；8 个 Cut 的时间和镜头衔接完整。
- [ ] 同一固定人物外观/服装/声线一致；产品和门店只引用真实素材。
- [ ] 用户逐字台词保留；没有虚构亲历、评价、优惠、地址或功效。
- [ ] 至少一个闭嘴停顿；口播、环境声、音乐边界清楚。
- [ ] 含本次风险负向约束，最终仅为模板正文，无内部检查表或解释。
