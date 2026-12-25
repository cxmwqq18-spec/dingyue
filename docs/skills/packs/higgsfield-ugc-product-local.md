---
name: higgsfield-ugc-product-local
title: Product Showcase Video
slug: higgsfield-ugc-product-local
summary: Put your product front and center with a clear voiceover and a simple hands-on demo.
version: hf-native-2026-12-26-v3
sourceRefs: [higgsfield-local-2026-12-19]
---

# 产品主角 UGC 广告

按原 Higgsfield 产品主角模板输出一条带四个 Cut 的 UGC 产品提示词：产品始终是主角，唯一辅助人物沉默，画外音承担叙述。

## 一、适用判断

**适用**：饮品、食品、消费品、美妆、家居小件等产品主角广告；需要真实手机 UGC 质感，产品外观、使用动作和可见结果清楚，默认竖屏 9:16。

**不适用**：达人第一人称口播为主（用 Creator Review）；步骤教学（用 How-To Tutorial）；开箱（用 Unboxing）；服装试穿（用 Outfit Try-On）；网站/SaaS 广告（用 Website Demo）。

判据：**画面主角是产品，人物只是沉默辅助，声音由画外音承担。**成立才用本技能。

## 二、输入模式

| 模式 | 写法 | 不可写 |
| --- | --- | --- |
| 有产品参考图 | 用平台引用 `@img1` 等锁定可见正面、比例、配色、标签、材质与使用场景 | 不编造未展示的背面、内部结构、品牌历史或功效 |
| 只有文字描述 | 只写用户给出的产品类别、用途、外观和环境；缺图不声称已锁定真实包装 | 不虚构品牌、价格、认证、评价、销量或数据 |
| 有演员参考 | 用 `@act1` 等；人物只露手部、前臂、半身或背景局部 | 不让人物抢主角、不对嘴说话、不换脸 |
| 时长/画幅 | 遵守用户设置；默认 9:16；15 秒按四拍分配，长视频同结构续写 | 不改变设置、不出现超出目标时长的时长或错误比例 |
| 缺关键事实 | 只用已确认事实，写诚实通用展示 | 不编造品牌、价格、折扣、功效或测试结果 |

## 三、结构

**必须严格按原 Higgsfield 提示词模板输出下面的结构**（纯文本标签，不用 Markdown `#` 标题，不输出内部检查表、注释或规则说明）：

```text
Style & Mood: UGC iPhone aesthetic — [自然窗光/室内光描述，不用影棚灯或金色黄昏], [STATIC locked-off / FIRST-PERSON-POV handheld / MIXED 的具体 POV 相机语言], social media vertical format.

Narrative Summary: [一句话概括 PRODUCT-INTRO → PRODUCT-DEMO-A → PRODUCT-DEMO-B → PRODUCT-RESULT 四拍弧线]。

Dynamic Description:
Cut 1 (0-2.5s) — [景别 + POV]: [PRODUCT-INTRO：产品在真实使用环境的静态引入，还未主动演示；产品摆放、可见面、环境动态和 5 个以上微动作；任何人物闭嘴不说话]。Hard cut to.
Cut 2 (2.5-7s) — [与 Cut 1 不同的景别 + POV]: [PRODUCT-DEMO-A：产品主动演示第一角度；写清左右手职责、产品机理、接触/重量/连续运动、5 个以上微动作；人物闭嘴]。Hard cut to.
Cut 3 (7-11s) — [与 Cut 2 不同的景别 + POV]: [PRODUCT-DEMO-B：第二角度/不同景别的主动演示，必须与 Cut 2 明显不同；产品状态变化清楚；5 个以上微动作]。Hard cut to.
Cut 4 (11-15s) — [收束构图不同于 Cut 1]: [PRODUCT-RESULT：演示后的可见结果或产品英雄收束；辅助人物可退出画面；产品稳定，5 个以上微动作]。

Static Description: [1–2 句：台面/室内环境、道具、光向与材质]。

Audio: Off-screen [female | male] UGC creator voiceover, iPhone microphone audio with natural room tone, NOT on-camera dialogue, NO lip-sync, no on-camera mouth movement: "[四句短口播，15 秒英文约 28–35 词，按四拍自然分配]" [仅用户明确要求时追加 Music: ...]。

Facial features clear and undistorted on any auxiliary person, mouth closed throughout. Shot on iPhone, casual handheld framing, natural ambient light, phone-sensor grain and realistic textures preserved, no retouch, no professional gloss — authentic UGC creator phone capture, NOT editorial product photography, NOT studio shoot, NOT magazine commercial. [与 POV 匹配的相机稳定性描述]. No on-screen text, no subtitles, no captions, no watermarks. [产品一致性、手部、物理、事实及本次风险的 Avoid / No 负向约束]。
```

结构与节奏要求：

1. **四拍必须不同**：Cut 1 仅产品引入、尚未主动演示；Cut 2/3 为两个明显不同的演示角度或景别；Cut 4 为可见结果或与 Cut 1 明显不同的英雄收束。四拍景别至少覆盖一个特写/微距、一个中景和一个中广角。
2. **其他时长**：按同比例分配四个 Cut 且每 Cut ≥ 0.5 秒；15 秒默认 `Cut 1 (0-2.5s)`、`Cut 2 (2.5-7s)`、`Cut 3 (7-11s)`、`Cut 4 (11-15s)`。长视频可在同模板内继续 Cut 5–Cut 8。
3. **辅助人物**：只作沉默辅助（手部、前臂、局部身体/背景）；嘴闭合、绝不对口型；性别与画外音一致；每 Cut 写明左右手职责，最多两只手同时动作。
4. **产品锁定**：按 `@img1` 等锁定可见正面、比例、配色、材质、标签布局和握持方式；不展示未给出的背面、内部结构或配件；产品始终为画面主角。
5. **场景与动作**：从品类推导真实使用环境，放 2–3 个合理道具作氛围（不当赠品）；自然光、真实居家场景；每 Cut 写 4–10 句具体动作/力学/微动作，Cut 间末尾保留 `Hard cut to.`（Cut 4 后不加）。
6. **模板标签**：必须保留 `Style & Mood:`、`Narrative Summary:`、`Dynamic Description:`、`Cut 1–4`、`Hard cut to.`、`Static Description:`、`Audio:` 及质量/负向尾部。

### 短输入创意补全与叙事质量（强制）

1. **短输入不能省掉广告结构**：用户只写产品名、品类或一句话时，必须根据品类、已确认产品信息、参考图和时长，扩展成完整产品广告；不能只读包装标签。
2. **完整叙事弧线**：Hook 钩子（Cut 1）→ 使用处境/需求（Cut 2）→ 产品展示与演示（Cut 3）→ 可见结果/证据与收尾引导（Cut 4；长视频延伸到 Cut 5–8）。画面动作要有递进，不只是把产品摆在桌上。
3. **画外音脚本要有用**：`Audio:` 中的画外音不能是标签罗列，要自然、口语化、有开场钩子、递进和收尾；15 秒英文约 30–40 词，30 秒约 60–75 词，长视频按比例扩展。
4. **禁止念标签**：避免整条脚本都是 `This is... / The label says... / The bottle holds... / It is described as...`；把已确认的产品事实自然融入演示和叙事。
5. **创意补全边界**：可以创造非欺骗性的日常场景、用户处境、情绪钩子和镜头故事；不能编造成分、规格、价格、折扣、医疗/减肥结果、保证、奖项、评价、销量或假亲历体验。没有真实体验资料时用主持人介绍口吻，但必须有完整广告叙事。

## 四、硬纪律

1. **素材诚实**：没有参考图不声称锁定真实包装；没有给出的品牌、价格、折扣、认证、评价、销量、地址、功效不编造；但短输入必须通过非欺骗性的场景、人物意图和镜头故事补全完整广告弧线。
2. **卖点不扩大**：一个核心卖点贯穿画面和旁白；用户给“滋润”不写医学功效，给“舒适”不写适合所有人体质。
3. **结构不输出**（内部推演不输出，但必须输出上面的原 Higgsfield 模板）：四拍检查表和规则说明留在内部；最终只包含完整模板正文，不含 Markdown `#` 标题、额外解释或生成说明。
4. **模板固定**：保留原模板的 Style & Mood / Narrative Summary / Dynamic Description / Cut headers / Hard cut to. / Static Description / Audio / 质量与负向段。
5. **口播与语言**：遵循平台语言规则（默认英文；用户原文明确强制其他语言时才用该语言）；15 秒英文约 28–35 词、分四个短句；用户逐字台词原样保留。
6. **风格与物理**：真实手机 UGC 质感，不用影棚/杂志大片；接触、重量、膏体/液体、布料和产品状态连续可信；无第三只手、多指、产品漂移或口型穿帮。

## 五、负向约束

- 避免产品外观、颜色、比例、标签文字、液位、内容物状态漂移；不展示未提供的背面、内部结构、包装文字或配件。
- 避免辅助人物开口、对嘴型、抢焦点或变成主角；避免第三只手、多指、手指穿入产品、握持悬空、接触不稳。
- 避免影棚硬光、环形灯、柔光箱、夸张电影调色、过度虚化、美颜磨皮、金色黄昏光；避免字幕、水印、平台外标识和文字乱码。
- 避免虚构品牌名、价格、折扣、限时、免费送、销量、评价、认证、医疗或绝对化功效；避免未经要求的背景音乐。
- 避免 Cut 间产品状态、人物手势、光向跳变；避免在对应 POV 下画面抖到不可用或失去手机感。

## 六、交付前自检

- [ ] 输出包含完整原模板标签和四个 Cut，含三个 `Hard cut to.`，无 Markdown `#` 标题或内部说明。
- [ ] 完整包含 Hook→处境/需求→产品展示/演示→证据/收尾的广告弧线，不是读标签。
- [ ] Cut 1 是产品引入，Cut 2/3 是不同演示角度，Cut 4 是结果或不同构图收束；四拍景别覆盖特写/中景/广角。
- [ ] 每个 Cut 有景别、POV、动作、手部职责和 5 个以上微动作；辅助人物全程闭嘴。
- [ ] 参考图/演员只用真实上传的 `@img1` / `@act1` 等；没有参考图不编造包装细节。
- [ ] 口播是自然钩子/递进/收尾，词数符合时长（15s 约 30–40 英文词；30s 约 60–75 英文词）；环境声自然；没有未经要求的音乐。
- [ ] 含产品一致性、手部物理、UGC 风格、事实和本次风险的负向约束，无虚构价格/功效/认证/评价。
