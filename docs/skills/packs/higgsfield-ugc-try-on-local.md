---
name: higgsfield-ugc-try-on-local
title: Clothing Try-On
slug: higgsfield-ugc-try-on-local
summary: Show the same creator wearing and styling your product from every angle.
version: hf-native-2026-12-28-v3
sourceRefs: [higgsfield-local-2026-12-19]
---

# 服装配饰试穿 UGC

按原 Higgsfield 试穿 UGC 模板输出八拍提示词：同一创作者从日常装硬切到商品穿搭，展示版型、材质细节、转身与最终造型。

## 一、适用判断

**适用**：服装、鞋包、配饰试穿展示；同一人物展示上身效果、版型、材质和不同场景穿搭。**不适用**：无人物纯产品展示（用 Product Showcase）；操作教学（用 How-To Tutorial）；开箱（用 Unboxing）；门店口播评测（用 Creator Review）。

判据：**看点是同一人物把商品穿上身并展示版型、细节和整体造型变化。**成立才用本技能。

## 二、输入模式

| 模式 | 写法 | 不可写 |
| --- | --- | --- |
| 有服装/配饰图 | 用 `@img1` 等锁定款式、剪裁、领口、袖口、印花、五金、颜色和材质 | 不改变版型、颜色、图案或增加不存在的细节 |
| 有人物参考 | 用 `@imgN` 按全局图片顺序固定脸、发型和体型，同一人物贯穿八拍 | 不换脸、不换发型，不出现镜像反转文字 |
| 只给文字 | 按文字描述基础穿搭和场景 | 不编造品牌、价格、面料成分、防水/显瘦等功效 |
| 缺真实对照 | 只展示上身和细节，不伪造前后对比或极端环境 | 不编造防水、弹力测试等证据 |

## 三、结构

**必须严格按原 Higgsfield 试穿 UGC 模板输出**（纯文本标签，不用 Markdown `#` 标题，不输出内部检查表）：

```text
Style & Mood: UGC iPhone aesthetic, [自然光描述], [SELFIE handheld / STATIC locked-off / MIXED 具体 POV 语言], social media vertical format.

Narrative Summary: [一句话概括八拍试穿：PRE_WEAR → WEARING/TWIRL → 版型 → 材质微距 → 转身 → 细节微距 → 场景造型 → FINAL_LOOK，语气自然真实]。

Dynamic Description:
Cut 1 (0-Xs) — [景别 + POV]: [PRE_WEAR：人物穿朴素日常装，手持或放置无品牌牛皮纸购物袋；商品未出现；不描述开袋/取商品/换装；左右手职责、动作、5 个以上微动作、表情；人在镜头前说话/口型同步]。Hard cut to.
Cut 2 (Xs-Ys) — [不同于 Cut 1 的景别 + POV]: [WEARING：硬切后人物已穿好商品，纸袋消失；不描述换衣过程；第一段此处做一次自然快速转身亮出背面再回正；手部、动作、5 个以上微动作、表情；口型同步（转身背对时短暂停顿）]。Hard cut to.
Cut 3 (Ys-Zs) — [不同于 Cut 2 的景别 + POV]: [FRONT_POSE：正面展示整体版型，重心/手势/轻微转动，5 个以上微动作；口型同步]。Hard cut to.
Cut 4 (Zs-As) — [微距/特写 + POV]: [TEXTURE_CLOSEUP：无手接触的面料/织法/边缘微距；双手垂在两侧或退出画面；人物闭嘴，画外音延续口播；5 个以上微动作]。Hard cut to.
Cut 5 (As-Bs) — [不同于 Cut 4 的景别 + POV]: [TURN：转身展示侧面/背面剪裁、垂坠和肩线，可回头看镜头；5 个以上微动作；口型同步]。Hard cut to.
Cut 6 (Bs-Cs) — [微距/特写 + POV]: [DETAIL：第二个无手接触微距，展示与 Cut 4 不同的细节（下摆/袖口/领口/五金/缝线）；人物闭嘴，画外音延续]。Hard cut to.
Cut 7 (Cs-Ds) — [不同于 Cut 6 的景别 + POV]: [STYLE_POSE：同一家中不同房间/角度的完整造型；手部职责、5 个以上微动作、口型同步]。Hard cut to.
Cut 8 (Ds-end) — [不同于 Cut 7 的景别 + POV]: [FINAL_LOOK：稳定自然的最终造型/轻微动作，可留最后一眼；口型同步，不额外加 CTA 尾]。

Static Description: [1–2 句：场景、房间/台面、道具、光向与材质]。

Audio: [按 Cut 说明口播方式：Cut 1/2/3/5/7/8 出镜口型同步；Cut 4/6 人物闭嘴、画外音延续；手机麦克风自然房间声；可选 Cut 2 转身衣物摩擦声。] "[用户逐字台词按八拍自然分配；无重复句子]"

[仅当用户明确要求时追加 Music: ...]

Facial features clear and undistorted, hairstyle consistent across all cuts. Garment silhouette, primary color, print, collar, sleeve, hem, hardware and recognizable details identical across every cut where it appears; realistic fit and natural drape. Shot on iPhone, natural lighting, social media aesthetic. [与 POV 匹配的相机稳定性]. No mirror or reflection shots, no on-screen text, no subtitles, no captions, no watermarks, no legible text on any object except product label, no extra/third hands or deformed limbs, no cinematic grade/film grain/deep bokeh/beauty filter. [与本次风险匹配的 Avoid / No 负向约束]。
```

关键要求：

1. **八拍完整**：Cut 1 试穿前日常装+无品牌纸袋、商品不可见；Cut 2 已穿商品+纸袋消失+仅第一段一次自然快速转身；Cut 3 正面版型；Cut 4 第一处无手微距；Cut 5 转身侧面/背面；Cut 6 第二处无手微距（不同细节）；Cut 7 新房间/新角度造型；Cut 8 最终定格。
2. **禁止镜头前换装**：Cut 1→2 只用硬切过渡；不描述开袋、取出商品、脱衣、穿衣、套头或拉拉链；Cut 2 后纸袋和试穿前服装不再出现。
3. **衣物一致性锁定**：全程保持轮廓、主色、印花、领口、袖口、五金、材质和合身度；转身时服装随身体自然运动但不改变设计；不出现镜面/镜像反转文字。
4. **手部与微距**：每 Cut 写明左右手职责、5 个以上微动作和不同表情；Cut 4/6 手不触碰、不拉伸、不遮挡衣物；相邻 Cut 景别/POV 不同。
5. **时间与 Cut 标记**：15 秒示例 `Cut 1 (0-1.9s)`、`Cut 2 (1.9-4.2s)`、`Cut 3 (4.2-6.1s)`、`Cut 4 (6.1-7.5s)`、`Cut 5 (7.5-9.4s)`、`Cut 6 (9.4-10.8s)`、`Cut 7 (10.8-13.1s)`、`Cut 8 (13.1-15s)`，按动作调整并覆盖目标时长；Cut 1→2 至 7→8 每条末尾写 `Hard cut to.`（7 处；Cut 8 后不加）。
6. **模板标签**：保留 `Style & Mood:`、`Narrative Summary:`、`Dynamic Description:` 8 个 Cut、`Static Description:`、`Audio:`、质量/负向尾部。

## 四、硬纪律

1. **素材诚实**：没有商品图不声称锁定真实版型/面料/图案；缺真实对照时不宣称防水、防晒、弹力、显瘦等测试结果。
2. **卖点不扩大**：用户说“舒适”不扩写为“零束缚/适合所有体型”，说“显高”不编造具体厘米数或医学体态效果。
3. **结构不输出**（内部推演不输出，但必须输出上面的原 Higgsfield 试穿模板）：规划和检查表不进入结果；最终只输出模板正文，不含 Markdown `#` 标题或额外解释。
4. **模板固定**：`Style & Mood:`、`Narrative Summary:`、8 个 Cut、7 处 `Hard cut to.`、`Static Description:`、`Audio:`、质量/负向尾部必须保留；八拍各自声音/口型方式写清。
5. **台词保留**：用户逐字台词原样保留；按八拍自然分配，不重复同一句；品牌名/产品名不翻译。
6. **人物/衣物一致**：同一人物脸、发型、体型和服装外观全程一致；品牌文字保持原样，不镜像反转。

## 五、负向约束

- 避免 Cut 2 后试穿前服装或牛皮纸袋再次出现；避免镜子、反射面、镜像文字和玻璃倒影。
- 避免 Cut 4/6 用手触摸、拉伸、捏住衣物或遮挡细节；避免多手、多指、手指穿模和肢体重复。
- 避免衣服图案漂移、颜色变化、版型忽宽忽窄、领口袖口结构改变或面料质感消失。
- 避免字幕、额外文字、品牌水印、电影滤镜、胶片颗粒、浅景深、美颜磨皮和棚拍硬光。
- 避免编造面料成分、价格、折扣、品牌故事、功能测试、医疗功效或用户没给的评价。
- 避免连续问候、同一句重复、口型与声音不同步、机械转圈和夸张慢动作。

## 六、交付前自检

- [ ] 输出包含原模板全部标签、8 个 Cut、7 处 `Hard cut to.`、质量与负向尾部，无 Markdown `#` 标题。
- [ ] Cut 1 试穿前装+纸袋、商品不可见；Cut 2 已穿商品+纸袋消失；Cut 2 后纸袋/旧装不再出现。
- [ ] 同一人物、发型和商品外观全部一致；八拍场景/衣物连续性正确。
- [ ] Cut 4/6 无手触碰且为不同衣物细节；Cut 1/2/3/5/7/8 口型同步、Cut 4/6 闭嘴画外音。
- [ ] 用户逐字台词保留；没有虚构功能、价格、评价或品牌信息；无镜面/反转。
- [ ] 含本次风险负向约束；最终仅为模板正文，无内部检查表或解释。
