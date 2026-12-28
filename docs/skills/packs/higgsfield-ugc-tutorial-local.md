---
name: higgsfield-ugc-tutorial-local
title: How-To Demo Video
slug: higgsfield-ugc-tutorial-local
summary: Show each step clearly so viewers can see how your product works.
version: hf-native-2026-12-28-v3
sourceRefs: [higgsfield-local-2026-12-19]
---

# 实物使用演示教程

按原 Higgsfield 教程 UGC 模板输出四拍操作演示：每一步一个可完成动作、清楚的手部与产品状态、步骤字幕和可见结果。

## 一、适用判断

**适用**：产品使用教学、操作演示、安装/涂抹/清洁/组装步骤；需要展示真实操作顺序和结果。**不适用**：无步骤纯展示（用 Product Showcase）；达人口播评测（用 Creator Review）；开箱揭晓（用 Unboxing）；试穿（用 Outfit Try-On）；网站口播（用 Website Demo）。

判据：**观众需要按顺序看清每一步操作及起止状态。**成立才用本技能。

## 二、输入模式

| 模式 | 写法 | 不可写 |
| --- | --- | --- |
| 有产品参考图 | 用 `@img1` 等锁定可见外观、材质、开合方式和颜色 | 不虚构未展示的隐藏结构、功能或配件 |
| 用户给步骤 | 按给出的顺序落地，不跳步、不换序 | 不添加没给出的功能或额外用法 |
| 只给目标 | 只展开该产品可见的基础操作（拿取、打开、使用、放置） | 不杜撰档位、清洁/治疗效果或配件 |
| 有演员/手部参考 | 用 `@imgN` 等按全局图片顺序固定人物/手部外观 | 不中途换手、换人或出现第三只手 |
| 步骤标题 | 仅按用户要求使用 `Step N — Heading`（1–4 个英文词），全片一致 | 不让模型生成复杂长句、乱码或额外水印 |

## 三、结构

**必须严格按原 Higgsfield 教程 UGC 模板输出**（纯文本标签，不用 Markdown `#` 标题，不输出内部检查表）：

```text
Style & Mood: UGC iPhone aesthetic, [匹配场景的自然光描述], [STATIC locked-off / SELFIE handheld / MIXED 的具体 POV 语言], social media vertical format. Each cut shows the on-screen text caption "Step N — Heading" baked into the frame in [一致简洁的字体风格], identical typography across cuts.

Narrative Summary: [一句话概括本段演示 Step X 到 Step Y，按时间顺序展示真实操作]。

Dynamic Description:
Cut 1 (0-Xs) — [景别 + POV]: [Step N：物理操作过程，写明操作者、左右手职责、拿取位置、施力方向、产品状态变化、5 个以上微动作和表情；baked caption "Step N — Heading" 在本 Cut 保持清晰可读、不重绘不变位]。Hard cut to.
Cut 2 (Xs-Ys) — [不同于 Cut 1 的景别 + POV]: [Step N+1：一步一个可完成动作，状态承接，手部职责、5 个以上微动作、表情进展；caption "Step N+1 — Heading" 保持 baked]。Hard cut to.
Cut 3 (Ys-Zs) — [不同于 Cut 2 的景别 + POV]: [Step N+2：继续真实操作，写清重量、握法、接触/落点、状态变化和 5 个以上微动作；caption "Step N+2 — Heading" 保持 baked]。Hard cut to.
Cut 4 (Zs-end) — [不同于 Cut 3 的景别 + POV]: [Step N+3：完成动作/可见结果与满足收束；5 个以上微动作；caption "Step N+3 — Heading" 保持不变；仅用户明确要求行动号召时，结尾可加简短自然口播/手势 CTA，不新增字幕]。

Static Description: [1–2 句：场景、台面/环境、道具、光向与材质]。

Audio: [She | He] speaks to camera, iPhone microphone audio with natural room tone[, 可选开头 1–3 个语气声]: "[四拍口播，按自然短语边界分配；用户逐字台词原样保留；CTA 仅按用户给出内容]"

[仅当用户明确要求时追加 Music: ...]

Facial features clear and undistorted, consistent clothing throughout. Shot on iPhone, natural lighting, social media aesthetic. [与 POV 匹配的手持微抖或 locked-off 固定机位描述]. The Step captions baked into each cut stay sharp, legible, undistorted and unchanged throughout; no additional on-screen text, subtitles, extra captions or watermarks; no cinematic color grade, film grain, shallow depth of field, bokeh, lens flare, beauty filter, extra hands or deformed hands. [与本次风险匹配的 Avoid / No 负向约束]。
```

关键要求：

1. **四拍操作弧线**：Cut 1 设置/开始 → Cut 2 第一关键动作 → Cut 3 继续/完成动作 → Cut 4 结果与收束；每拍只做一个可完成主操作，状态承接；不编造步骤凑数。
2. **步骤标题**：按 `Step N — Heading` 简短形式、同一字体/位置，每个 Cut 保持 baked 清晰；不生成动画字幕或额外文字。
3. **重量与握法**：重物双手、身体前倾或用力表情；轻物单手自然握持；小件拇指食指捏取靠近镜头；按手部相对尺寸描述大小，不夸张变形。
4. **微动作与表情**：每 Cut 4–10 句具体操作与 5 个左右微动作（重心、手指、手腕、视线、呼吸、嘴角）；表情逐拍变化。
5. **景别与 Cut 标记**：相邻 Cut 景别不同；Cut 1→2、2→3、3→4 末尾写 `Hard cut to.`（Cut 4 后不加）；15 秒示例 `(0-3.5s)/(3.5-7.5s)/(7.5-11.5s)/(11.5-15s)`，按动作调整且覆盖目标时长。
6. **模板标签**：保留 `Style & Mood:`、`Narrative Summary:`、`Dynamic Description:`、`Cut 1–4`、`Static Description:`、`Audio:` 与质量/负向尾部。

## 四、硬纪律

1. **素材诚实**：不编造功能、档位、配件、疗效或未展示结构；无产品图时只按用户描述和可见基础操作写，不声称锁定真实包装。
2. **卖点不扩大**：只展示可见操作与结果；用户说“更好用”不升级为“省时 50%”“零失败”等无依据结论。
3. **结构不输出**（内部推演不输出，但必须输出上面的原 Higgsfield 教程模板）：规划和检查表不进入结果；最终只输出模板正文，不含 Markdown `#` 标题或额外解释。
4. **模板固定**：`Style & Mood:`、`Narrative Summary:`、`Dynamic Description:` Cut 1–4、`Static Description:`、`Audio:`、步骤 caption 和质量/负向尾部必须保留。
5. **不杜撰步骤**：步骤不足只写真实子动作；同拍不混合多个不同操作；相邻拍状态清楚承接。
6. **口型与台词**：用户逐字台词原样保留；口播镜头同步口型，非口播/细节镜头人物闭嘴。

## 五、负向约束

- 避免手指穿入产品、握持悬空、产品比例漂移、开合方向错误、产品突然消失或状态不连续。
- 避免步骤跳序、遗漏关键状态、同拍两只以上手做复杂动作、把不可能同时发生的动作写在一起。
- 避免棚拍硬光、电影滤镜、过度虚化、美颜磨皮、镜面反射、水印、平台外标识和杂乱文字。
- 避免编造参数、效果对比、医疗功效、折扣、评价或认证；无真实对照资料时不生成前后对比。
- 避免未经用户要求的音乐；避免复杂字幕、额外文字和装饰；避免换脸/换装、多指、畸形手、嘴型与声音不同步。

## 六、交付前自检

- [ ] 输出包含原模板标签、4 个 Cut、3 处 `Hard cut to.`、质量与负向尾部，无 Markdown `#` 标题。
- [ ] 4 拍按顺序连续、状态承接，每拍一个主要操作；动作都是真实可见操作。
- [ ] 手部职责、重量、相对尺寸、接触和落点清楚；步骤标题 baked 清晰不变（如使用）。
- [ ] 景别和表情逐拍变化；Cut 4 呈现可见结果；用户逐字台词保留。
- [ ] 无虚构参数、功效、对照、价格或认证；无内部标题、检查表或解释。
- [ ] 含本次风险负向约束；最终仅为模板正文。
