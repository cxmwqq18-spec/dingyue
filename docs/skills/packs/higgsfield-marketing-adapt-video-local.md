---
name: higgsfield-marketing-adapt-video-local
title: Reference Ad Remake
slug: higgsfield-marketing-adapt-video-local
summary: Use the pacing and persuasion flow of a reference ad for your own original video.
version: hf-native-2026-12-20-v1
sourceRefs: [higgsfield-local-2026-12-19]
---

# 借鉴参考广告结构做原创视频

按原 Higgsfield 参考广告改编模板输出：提取参考广告的说服结构，保留节拍功能，产出全新原创概念、开场、分时脚本、镜头表、CTA 和提示词；不复制原片人物/台词/镜头/声音。

## 一、适用判断

**适用**：用户给出参考广告结构、节拍描述或可参考的视频说明，希望制作同结构但原创的视频创意和提示词。**不适用**：直接照搬原片；只替换开头保留后段（用 Different Openings）；多市场多变量版本（用 Ad Variations）；没有参考广告且要求完全从零创作时按普通视频技能处理。

判据：**核心任务是“借结构做原创”，且可拿到参考广告的节拍功能或用户描述。**成立才用本技能。

## 二、输入模式

| 模式 | 写法 | 不可写 |
| --- | --- | --- |
| 有参考广告结构/节拍描述 | 提炼受众认知、首帧、说服顺序、产品首次亮相时间、证明方式、收尾行动 | 不照搬原片台词、人物、声音、镜头构图或品牌 |
| 有产品图/演员图 | 用 `@img1`、`@actN` 等指定新片真实素材 | 不虚构未上传的参考图或演员 |
| 只有笼统参考描述 | 只借能确认的节拍功能，缺失信息写成通用可执行结构 | 不编造参考片精确秒数、数据或台词 |
| 没有参考广告信息 | 明确按可用信息写原创方案，不声称已按参考结构改编 | 不编造已观看原片 |

## 三、结构

**必须按原 Higgsfield 参考广告改编交付模板输出**（纯文本字段；禁止 Markdown `#` 标题；不输出内部检查表）：

```text
Reference Structure: [受众原有认知/痛点 → 首帧抓注意 → 说服顺序 → 产品首次亮相时机与方式 → 证据/演示 → 收尾行动；说明节拍数及如何控制在参考 ±1 拍；改动产品亮相时机时写理由；无参考信息时写 Not provided — working from user description only]

Concept: [一个原创核心概念，不与原片人物/台词/镜头相同]

Character / Presenter: [原创人物设定或明确不出镜方案；引用 @act1 等真实演员素材时写清]

Opening Options: [列出 5 个不同首帧与开头方向，编号 1–5，简洁具体]

Selected Opening: [选择其中一个并说明为什么适合本片]

Timed Original Script & Shot List:
0:00 to 0:03 — [画面/镜头/动作/声音/字幕或叠字；按真实语速核台词]
0:03 to 0:06 — [继续时间段，覆盖目标时长；每段包含动作、镜头、声音，动作物理可行]

CTA Options: [三档行动号召：软 / 中 / 硬，各一句]

Selected CTA: [选择一档并说明与目标匹配]

On-screen Text: [仅写需要的字幕/叠字，简短、可执行；不与画内实物标识混淆]

Missing Assets / Production Notes: [缺少的素材或拍摄条件；不足以完成时标出，不虚报已完成]

Post-test Variables: [三个可后测变量，如钩子、证明方式、CTA 强度]

Final Original Prompt: [基于以上方案写一条完整原创视频提示词，包含目标时长、画幅、镜头/动作/声音、参考引用和 Avoid/No 负向约束]

Negative Constraints: Avoid copying the reference ad's people, voices, dialogue, music, shots, brand marks or distinctive scenes; avoid invented facts, prices, discounts, ratings, reviews, awards, certifications, medical or absolute claims; avoid mismatched duration, lip-sync, frozen/teleporting props, extra hands, watermarks and unreadable text. [补充本次真实风险]
```

关键要求：

1. **只借结构**：原创节拍数与参考相差不超过 1 拍；产品首次亮相时机可调整但必须写理由；不借人物身份、台词、配乐、镜头构图或品牌。
2. **原创五选一**：Opening Options 必须写出 5 个真正不同的首帧/开头方向，再明确 Selected Opening；不要只写一个开头。
3. **带时间的原创脚本与镜头表**：按目标时长写连续时间段，包含画面、动作、镜头、声音/字幕和台词；按真实语速核对台词，不把 30 秒内容塞进 15 秒。
4. **CTA 三选一**：给出软/中/硬三档，再选一个与投放目标匹配；不虚构价格、优惠或保证。
5. **缺失素材不虚报**：缺少参考片画面时只按用户描述分析，不编造原片精确数据；缺少产品图/实拍证据时不虚构包装或测试。
6. **最终提示词**：`Final Original Prompt` 必须可直接生成，遵循平台输出语言与引用规则（`@imgN`/`@actN`），包含必要画面、动作、声音、时长和负向约束。

## 四、硬纪律

1. **素材诚实**：未看到参考片画面只依据用户描述分析；不编造参考片台词、数据、品牌或结论；没有产品图/实拍证据不虚构包装或测试。
2. **卖点不扩大**：不迁移参考片的夸张承诺；只使用用户确认的产品事实与可被画面证明的卖点。
3. **结构不输出**（内部推演不输出，但必须输出上面的原 Higgsfield 参考改编模板）：内部检查表、规则说明不进入结果；最终按模板字段输出，不含 Markdown `#` 标题或额外解释。
4. **不复制原片**：不借人物身份、演员脸、原台词、原配乐、原品牌标识或可识别镜头；只借抽象节拍功能。
5. **一个核心概念**：一版只用一个概念、一个主卖点、一个行动；不混入多套叙事。
6. **时长与台词可信**：时间轴连续覆盖目标时长，口播按自然语速留呼吸和画面展示时间；用户逐字台词原样保留。

## 五、负向约束

- 避免复刻参考广告人物、声音、台词、镜头顺序、配乐或品牌元素；避免像素级模仿和可识别场景搬运。
- 避免虚构产品性能、价格、折扣、销量、评价、认证、权威背书、医疗或绝对化承诺。
- 避免时长超限、台词过密、口型不同步、镜头间产品状态跳变、手部畸变与多余手指。
- 避免画面文字乱码、水印、平台外标识、过度虚化、无关文字淹没主体。
- 避免素材缺失时假装已有参考片证据或原片结构；避免把推测写成确定事实。
- 避免未经要求的音乐和夸张音效；避免直接沿用原片台词声轨。

## 六、交付前自检

- [ ] 输出包含原模板全部字段：Reference Structure / Concept / Character / 5 Opening Options / Selected Opening / Timed Script & Shot List / 3 CTA Options / Selected CTA / On-screen Text / Missing Assets / Post-test Variables / Final Original Prompt / Negative Constraints。
- [ ] 已说明参考结构与节拍数（或明确无参考信息），原创节拍数与参考相差不超过一拍；无 Markdown `#` 标题。
- [ ] 新概念、人物、台词、场景和镜头为原创，没有复用原片台词/人物/声音/镜头。
- [ ] 时间轴、动作、镜头、声音和台词完整，时长与语速匹配；CTA 三档且只选一个。
- [ ] 最终提示词可执行，引用真实素材，含负向约束；无虚构数据、认证、优惠或价格。
- [ ] 缺参考信息或素材时如实标注，没有伪造原片内容或已完成制作。
