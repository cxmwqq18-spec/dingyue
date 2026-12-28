---
name: higgsfield-ugc-unboxing-local
title: Unboxing Video
slug: higgsfield-ugc-unboxing-local
summary: Open the package, reveal the product and share the first impression.
version: hf-native-2026-12-28-v3
sourceRefs: [higgsfield-local-2026-12-19]
---

# 开箱广告 UGC

按原 Higgsfield 开箱 UGC 模板输出四拍开箱提示词：完整包装 → 揭晓 → 产品焦点 → 满意收束。

## 一、适用判断

**适用**：实体商品开箱、包装揭晓、新品第一印象；有包装/快递箱可展示。**不适用**：无包装纯功能演示（用 Product Showcase）；步骤教学（用 How-To Tutorial）；无真实包装却要求虚构品牌盒。

判据：**看点是“包装被打开、产品出现”的揭晓时刻。**成立才用本技能。

## 二、输入模式

| 模式 | 写法 | 不可写 |
| --- | --- | --- |
| 有包装/产品图 | 用 `@img1` 等锁定包装类型、颜色、印刷、产品外观 | 不虚构内衬、赠品、配件、品牌 logo 或未展示面 |
| 有演员参考 | 用 `@imgN` 按全局图片顺序固定人物、服装和发型 | 不换脸、换装或突然换场景 |
| 仅有文字 | 只写用户描述的包装类别；不声称真实品牌包装 | 不编造品牌名、标签文字或型号 |
| 多段/续段 | 第一段完成揭晓；后续进入使用/体验，包装不再出现 | 不让包装消失后重新出现或重新问候 |

## 三、结构

**必须严格按原 Higgsfield 开箱模板输出**（纯文本标签，不用 Markdown `#` 标题，不输出内部检查表）：

```text
Style & Mood: UGC iPhone aesthetic, [自然光描述], [SELFIE handheld / STATIC locked-off / MIXED 具体 POV 语言], social media vertical format.

Narrative Summary: [一句话概括 PACKED → REVEAL → PRODUCT-FOCUS → SATISFACTION，点明自然真实、有参与感的创作者语气]。

Dynamic Description:
Cut 1 (0-Xs) — [景别 + POV]: [PACKED：密封包装为焦点，产品不可见；包装在平稳台面；手部职责、开合/胶带/盒盖动作、5 个以上微动作和表情；普通快递箱可一次利落划胶带后把小刀放旁边，品牌礼盒按实际开合方式且不出现刀/胶带；产品不提前出现]。Hard cut to.
Cut 2 (Xs-Ys) — [不同于 Cut 1 的景别 + POV]: [REVEAL：产品正从打开包装中出现/被取出，包装退到边缘失焦；写清手部动作、重量、接触、5 个以上微动作、表情]。Hard cut to.
Cut 3 (Ys-Zs) — [不同于 Cut 2 的景别 + POV]: [PRODUCT-FOCUS：包装完全退出画面；产品成为主角，托起或靠近镜头展示材质、正面、比例、颜色和可见细节；5 个以上微动作]。Hard cut to.
Cut 4 (Zs-end) — [不同于 Cut 3 的景别 + POV]: [SATISFACTION：只保留人物和产品（包装彻底消失），满意反应/真实使用状态/稳定英雄收束；5 个以上微动作，结尾稳定]。

Static Description: [1–2 句：场景、台面/环境、道具、光向与材质]。

Audio: [She | He] speaks to camera, iPhone microphone audio with natural room tone[, 可选开头 1–3 个语气声]: "[四拍口播，按自然短语边界分配；开场第一词直接进入内容，不用 Hey/Okay/Stop scrolling 等暖场词]"

[仅当用户明确要求时追加 Music: ...]

Facial features clear and undistorted, consistent clothing throughout. Shot on iPhone, natural lighting, social media aesthetic. [与 POV 匹配的手持微抖或 locked-off 固定机位描述]. No on-screen text, no subtitles, no captions, no watermarks. [包装连续性、手部物理、产品一致性、事实与负向约束]。
```

关键要求：

1. **四拍固定状态**：Cut 1 完整密封包装、产品不可见；Cut 2 揭晓、包装退场；Cut 3 产品特写、包装消失；Cut 4 只留人物+产品；Cut 2 后包装绝不再出现或复原。
2. **第一帧和第一声**：Cut 1 第一帧已在动作中，第一句话或开场声在开头约 0.4 秒内出现；第一词直接进入钩子，禁止寒暄；每 Cut 写 4–10 句与 5 个以上微动作。
3. **景别与 Cut 标记**：Cut 1→2、2→3、3→4 末尾写 `Hard cut to.`；相邻 Cut 景别、动作、表情不同；保留 `Style & Mood:`、`Narrative Summary:`、`Dynamic Description:`、`Static Description:`、`Audio:` 标签。
4. **时间示例**：15 秒可用 `Cut 1 (0-3.5s)`、`Cut 2 (3.5-8s)`、`Cut 3 (8-11s)`、`Cut 4 (11-15s)`，按动作调整且覆盖目标时长；每 Cut ≥ 0.5 秒。
5. **真实包装与物理**：有包装图必须按参考图写；无图用通用包装；手部职责和重量可信（重盒双手/轻盒单手），不悬浮；音效对应胶带/纸盒/布料/开启声；未经要求无音乐。
6. **台词和风格**：用户逐字台词原样保留；真实 UGC 手机感，不用棚拍硬光；人物口型与口播同步。

## 四、硬纪律

1. **素材诚实**：包装形象、内容物、配件、品牌只按真实参考/用户描述；无包装图不声称锁定包装，不编造赠品/内衬/品牌 logo。
2. **卖点不扩大**：只展示可见产品和用户确认的卖点；不凭包装外观编造价格、材料等级、认证或功效。
3. **结构不输出**（内部推演不输出，但必须输出上面的原 Higgsfield 开箱模板）：四拍状态、检查表和规则说明不进入结果；最终只含模板正文，无 Markdown `#` 标题或额外解释。
4. **模板固定**：`Style & Mood:`、`Narrative Summary:`、`Dynamic Description:` Cut 1–4、`Static Description:`、`Audio:`、质量/负向尾部及三个 `Hard cut to.` 必须保留。
5. **第一词直接进入内容**：禁止暖场词、空泛寒暄；后续段不重复问候。
6. **手与产品连续**：开盒前后手的位置、拿取方式、产品朝向、光线和状态连贯；口型同步；非口播闭嘴。

## 五、负向约束

- 避免 Cut 2 之后包装再次出现、被合上或复制；避免 Cut 1 提前完整露出产品。
- 避免四拍同一景别/同一表情；避免木头式站立、台词重复、空泛赞美和 AI 套话。
- 避免手指穿入包装/产品、胶带动作不物理、产品悬浮、盒子透空或比例变形；避免多手、多指、畸形手、口型错位。
- 避免棚拍硬光、影棚背景、夸张电影调色、过度虚化、美颜磨皮、镜面反射、字幕水印和平台外标识。
- 避免虚构价格、折扣、限量、评价、销量、赠品或认证；避免未经用户要求的背景音乐。

## 六、交付前自检

- [ ] 输出保留原模板标签、四个 Cut、三个 `Hard cut to.`、质量与负向尾部，无 Markdown `#` 标题。
- [ ] Cut 1 完整包装且产品不可见；Cut 2 揭晓；Cut 3/4 包装消失且不再出现。
- [ ] 第一帧在开箱动作中，第一词不是暖场词；每 Cut 有具体微动作，景别/表情有变化。
- [ ] 包装类型与参考图/描述一致；手部动作符合开盒方式和重量；口型同步。
- [ ] 无虚构品牌、配件、功效、价格或评价；用户逐字台词保留。
- [ ] 含本次风险负向约束；最终仅为模板正文，无内部检查表或解释。
