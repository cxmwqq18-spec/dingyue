---
name: higgsfield-ugc-review-local
title: Product Review Video
slug: higgsfield-ugc-review-local
summary: A creator reviews and demonstrates your product on camera in a real-life setting.
version: hf-native-2026-12-26-v3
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

Narrative Summary: [一句话概括完整广告弧线：钩子→观众处境/需求→产品出现→展示/证据→收尾引导，点明自然、真实、有参与感的创作者语气]。

Dynamic Description:
Cut 1 (0-Xs) — [景别 + POV]: [开场第一帧已在动作中；手部职责、动作、神态、产品/场景位置、2 个以上微动作和钩子；She says: "开场钩子台词"；不要先站定或寒暄]。Hard cut to.
Cut 2 (Xs-Ys) — [不同于上一 Cut 的景别 + POV]: [处境/需求推进与动作、左右手职责、表情、微动作；She says: "第二句台词"]。Hard cut to.
Cut 3 (Ys-Zs) — [景别 + POV]: [产品使用/场景证据演示，一拍一个主要动作；She says: "第三句台词"]。Hard cut to.
Cut 4 (Zs-As) — [景别 + POV]: [细节/特写或新使用角度，和 Cut 3 不同；可静音或继续保持旁白/口播]。Hard cut to.
Cut 5 (As-Bs) — [景别 + POV]: [体验/场景延展或证据，不重复 Cut 2–4；She says: "第五句台词"]。Hard cut to.
Cut 6 (Bs-Cs) — [景别 + POV]: [第二个细节/使用结果或局部证据；She says: "第六句台词"]。Hard cut to.
Cut 7 (Cs-Ds) — [景别 + POV]: [新环境/新角度或收尾前完整展示；She says: "第七句台词"]。Hard cut to.
Cut 8 (Ds-end) — [景别 + POV]: [自然收束或清晰但不过度承诺的下一步；She says: "收尾台词"；可留轻微动作]。

Static Description: [1–2 句：场景、台面/环境道具、光向与氛围]。

Audio: [She | He] speaks to camera, iPhone microphone audio with natural room tone[, 可选开头 1–3 个语气声]: "[按八拍自然分配的用户逐字口播/完整脚本；与每个 Cut 内嵌台词一致，不重复同一句/卖点]"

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

### 短输入创意补全与叙事质量（强制）

1. **短输入不能省掉广告结构**：用户只写产品名、品类或一两句话时，必须根据商品品类、已确认产品信息、参考图和时长，把它扩展成完整可看的短视频广告；不能只把标签文字逐条读出来。
2. **完整叙事弧线**：必须设计 Hook 钩子（Cut 1，开头 1–3 秒）→ 观众处境/需求/日常瞬间（Cut 2）→ 产品出现（Cut 3）→ 展示/证据（Cut 4–6）→ 收尾/下一步引导（Cut 7–8）。每个 Cut 的动作、镜头和情绪递进要服务这条弧线。
3. **台词内嵌到每个 Cut**：每个开口的 Cut 必须在 `Dynamic Description` 里写出逐字台词（例如 `She says: "..."`），同时在 `Audio:` 保留完整口播脚本；不能只写 `she speaks the line` 却没有具体台词。静音/细节 Cut 可保留，但 30 秒至少要有 5 个开口 Cut，15 秒至少 4 个。
4. **禁止念标签**：不能整条脚本都是 `This is... / The label says... / The bottle holds... / It is described as...` 的包装文字罗列。台词要有钩子、对话感、递进和收尾；同时把已确认的产品事实自然融入，不要生硬念规格。
5. **口播量与节奏**：英文口播按每秒约 2–2.5 个词控制，15 秒约 30–40 词，30 秒约 60–75 词（扣除有意设计的静音细节节拍）；中文等语言按自然语速匹配。不要留大段无意义空白，也不要赶得听不清。
6. **创意补全边界**：可以依据产品品类和确认事实，创造非欺骗性的日常场景、目标人群处境、情绪钩子、主持人身份/意图和镜头故事；不能编造产品成分、规格、价格、折扣、疗效、减肥/医疗结果、保证、奖项、评价、销量或假的亲历体验。没有真实体验资料时，用主持人介绍口吻（如 `If you're looking for...`、`The label describes...`、`Here is what this product is for...`），但依然要有场景、钩子和完整叙事，不能退化成读标签。

## 四、硬纪律

1. **素材诚实**：无产品图不声称锁定包装；无门店图不编地址、菜单、价格、营业时间；无真实体验资料不虚构亲历体验；但短输入必须通过非欺骗性的场景、人物意图和镜头故事补全完整广告弧线。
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
- [ ] Cut 1 第一帧在动作中，第一句不是暖场词；完整包含 Hook→处境/需求→产品出现→展示/证据→收尾引导的叙事弧线。
- [ ] 每个开口 Cut 都在 Dynamic Description 内嵌逐字台词，`Audio:` 保留完整脚本；不是念标签式罗列。
- [ ] 台词词数符合时长（15s 约 30–40 英文词；30s 约 60–75 英文词），至少一个闭嘴/细节停顿。
- [ ] 同一固定人物外观/服装/声线一致；产品和门店只引用真实素材。
- [ ] 用户逐字台词保留；没有虚构亲历、评价、优惠、地址、医疗/减肥功效或保证。
- [ ] 口播、环境声、音乐边界清楚。
- [ ] 含本次风险负向约束，最终仅为模板正文，无内部检查表或解释。
