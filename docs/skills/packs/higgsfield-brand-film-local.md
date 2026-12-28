---
name: higgsfield-brand-film-local
title: Brand Story Video
slug: higgsfield-brand-film-local
summary: A cinematic brand or storefront film with polished lighting, camera moves and sound.
version: hf-native-2026-12-28-v3
sourceRefs: [higgsfield-local-2026-12-19]
---

# 电影感商业品牌片

按原 Higgsfield 电影感品牌片模板输出时间块镜头脚本，锁定物理、光线方向、参考层级、动作/相机与声音连续性。

## 一、适用判断

**适用**：品牌形象片、门店/餐饮氛围片、产品形象片、品牌宣言；可以无旁白；重视摄影机运动、光线、质感与声音氛围。**不适用**：快节奏口播评测（用 Creator Review）；步骤教学（用 How-To Tutorial）；开箱/试穿为主（用对应 UGC 技能）；没有门店/品牌事实却要求编造地址、价格或历史。

判据：**交付物是带电影摄影语言的品牌氛围/产品形象片，而不是 UGC 口播或操作步骤。**成立才用本技能。

## 二、输入模式

| 模式 | 写法 | 不可写 |
| --- | --- | --- |
| 有产品/门店参考图 | 用 `@img1` 等指定产品、店面、空间、招牌与材质 | 不编造未展示的招牌、菜单、地址、价格、历史 |
| 有品牌描述 | 提炼一个可见或可听的品牌记忆点贯穿开头与结尾 | 不堆砌未提供的价值观口号 |
| 有演员参考 | 用 `@imgN` 按全局图片顺序固定人物外观；可裁剪、背身或作为环境一部分 | 不编造真实姓名、评价或代言 |
| 无对白/无旁白 | 用环境声、动作声与节奏完成转折，片尾留白 | 不强行加台词/旁白/歌词 |
| 默认语言 | 按平台规则默认英文；明确强制其他语言才切换 | 不翻译品牌名、产品名、招牌原文 |

## 三、结构

**必须按原 Higgsfield 电影感品牌片的时间块模板输出**（纯文本时间块和字段；禁止 Markdown `#` 标题；不输出内部检查表）：

```text
Style & Mood: [电影感视觉基调；明确本片唯一可见或可听的品牌记忆点，以及它如何在开头与结尾呼应；按平台输出语言规则]。

Reference & Lighting Lock: [有参考素材时写清 @imgN 的参考层级（人物、地点、道具都按全局图片顺序引用）：身份参考控制脸/体型/服装；地点参考控制建筑/材质/地理/光线方向；道具参考控制形状/比例/材质/手部接触/状态。写明主光源、方向、相机相对光源的侧面、主体明暗、背景亮度和曝光优先级；逆光时写清主体在镜头与亮背景之间、镜头在暗侧、只靠轮廓光/边缘光/湿反光/眼神光揭示细节。禁止无来源平光、美颜补光、影棚光。]

Shot Sequence:
0:00 to 0:03
Subject position: [主体在画面中的位置、前后景层次、首帧焦点]
Action: [具体动作、接触、重心/重量/惯性；禁止悬浮/瞬移/穿模]
Camera behavior: [焦段、机位、运动方向/速度、落幅与稳定性]
Critical prop state: [道具/产品/液位/服装/材质状态及承接]
Physics: [重力、质量、惯性、摩擦、接触、液体/布料/毛发跟随、碰撞/反作用]
Audio: [对应音效、环境声、是否提前引出下一镜；如无对白说明无对白]

0:03 to 0:06
Subject position: ...
Action: ...
Camera behavior: ...
Critical prop state: ...
Physics: ...
Audio: ...

[按目标时长继续 0:06 to 0:09、0:09 to 0:12、0:12 to 0:15 等时间块；每次切换写明原因，动作在可用时间内物理可行；最后一块给出可读的品牌/产品停留空间]

Dialogue: [只写用户提供的引号台词或旁白；没有就写 No dialogue / No narration；不添加额外词、广告词、字幕或画外音；有对白时对白前后保留至少 1 秒静默（或按用户要求明确 0.3 秒内开场），对白时环境音让位并清晰可控，嘴部只在说话时动。]

Negative Constraints: Avoid floating or weightless objects, teleporting, rubbery CG motion, impossible physics, frictionless feet, liquid moving against gravity, sudden prop/garment/liquid state jumps, unrequested camera shake, flat unlit exposure, multiple conflicting light sources, cool/warm color temperature drift, unreadable or deformed signage/menu/price text, invented brand history, ratings, certifications, prices, discounts, medical or absolute claims, subtitles, watermarks, off-platform logos, and unrequested music or voiceover. [补充本次真实风险]
```

关键要求：

1. **一个记忆点**：开头与结尾呼应同一可见/可听品牌特征（门头暖光、咖啡声、鞋底落地声、材质反射等）；不要每镜塞新卖点或口号；先回答“看完记住什么、下一步做什么”。
2. **首帧与镜头运动**：首帧明确主体、前后景、主光方向、焦点；每块包含时间、焦段/机位、可见主体、动作、落幅；连续长镜头与多镜按动作需要决定，每次切换要有理由；接点检查手势、液位、道具位置、光向和服装连续性。
3. **物理锁定**：动作有因果；行走有脚跟落地、重心转移、髋部偏移、脚尖蹬地；液体沿重力流动、飞溅/滴落有方向和黏度；布料/毛发有延迟跟随；门/设备有惯性和阻力；无悬浮、瞬移、穿模、反关节和塑料感 CG 运动。
4. **光线优先**：先定主光+方向+相机侧+暗面/亮面+曝光优先级；同一场景连续镜头保持光向、色温和阴影逻辑；禁止无依据补平光和多重冲突光源。
5. **时间块**：使用 `0:00 to 0:03` 等时间块；每块写 Subject position / Action / Camera behavior / Critical prop state / Physics / Audio；块内事件不矛盾，动作需在时间内物理上完成。
6. **输出格式保留**：必须保留 `Style & Mood:`、`Reference & Lighting Lock:`、`Shot Sequence:`、时间块及字段、`Dialogue:`、`Negative Constraints:`；不要 Markdown `#` 标题或内部说明；后期文字如需出现可用 `Post-production Text:` 单独列出，不让生成模型乱画文字。

## 四、硬纪律

1. **素材诚实**：没有门店/产品图不虚构招牌、地址、菜单、历史、主厨或认证；参考图只按 `@imgN` 写可见细节。
2. **卖点不扩大**：品牌情绪不替代事实；不编造“行业第一”“百年工艺”“零添加”等无法核验结论。
3. **结构不输出**（内部推演不输出，但必须输出上面的原 Higgsfield 时间块模板）：规划、检查表、规则解释不进入结果；最终只含模板正文，无 Markdown `#` 标题或额外解释。
4. **一个记忆点**：开头与结尾呼应同一个品牌感官特征；不要每镜切换主题。
5. **光线方向一致**：同一场景连续镜头保持主光、色温、阴影与曝光逻辑；不得无故变成平光或无来源多光源。
6. **物理连续与台词**：人物/道具/液体/布料/门窗/车辆动作有重量和惯性，切镜前后状态连续；对白只用用户给的引号台词，不额外加词、字幕或画外音；嘴部只在说话时动。

## 五、负向约束

- 避免悬浮人物/物体、无重量感、瞬移、穿模、反关节、布料/头发布料不跟随、液体逆重力流动、橡皮般 CG 运动、脚底无摩擦滑行。
- 避免无来源多重光源、平光美颜、过度柔焦、镜头光晕滥用、无依据背景虚化、色温/曝光漂移。
- 避免产品外观/包装比例/颜色/标识变化；避免招牌/菜单/价格文字变形乱码；避免字幕、水印、平台外标识。
- 避免编造品牌历史、销量、评分、认证、折扣、倒计时或医疗功效；避免台词/旁白与口型不符。
- 避免镜头间光向、道具位置、液位、服装和空间关系跳变；避免无意义炫技转场、未经用户要求的音乐/旁白/可读文字。
- 避免用“其余保持不变”约束一个没有原视频的新生成任务；避免把无关角色/场景/名词塞进当前镜头。

## 六、交付前自检

- [ ] 输出含 `Style & Mood` / `Reference & Lighting Lock` / `Shot Sequence` 时间块字段 / `Dialogue` / `Negative Constraints`，无 Markdown `#` 标题。
- [ ] 开头与结尾呼应同一可见/可听品牌记忆点；每个切换有理由，时间块覆盖目标时长。
- [ ] 每块写明主体位置、动作、相机行为、关键道具状态、物理和音频；动作无悬浮/瞬移/穿模。
- [ ] 光线主光方向、相机侧、曝光优先级和连续镜头光向一致；逆光有条件描述。
- [ ] 参考素材只按真实上传的 `@imgN` 全局图片顺序使用；没有虚构品牌事实、价格、认证或医疗功效。
- [ ] 对白只用用户提供的引号台词；含必要负向约束，最终仅为模板正文，无内部检查表或解释。
