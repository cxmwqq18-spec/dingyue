---
name: higgsfield-ugc-website-local
title: Website Demo Video
slug: higgsfield-ugc-website-local
summary: A host presents your website or app while real screenshots appear on screen.
version: hf-native-2026-12-28-v3
sourceRefs: [higgsfield-local-2026-12-19]
---

# 网站与 SaaS 广告

按原 Higgsfield 单镜头网站广告模板输出：一位固定主持人连续口播讲一个真实任务，真实界面截图只在后期叠加，绝不生成假 UI。

## 一、适用判断

**适用**：推广网站本身、SaaS、在线服务或订阅产品；有真实界面截图或可核功能资料；主持人出镜口播。**不适用**：实体商品展示（用对应产品 UGC 技能）；没有截图却要求展示复杂界面；无依据的价格、免费额度或功能承诺。

判据：**产品是网站/软件服务，核心是“单镜头主持人口播 + 真实截图后期叠加”。**成立才用本技能。

## 二、输入模式

| 模式 | 写法 | 不可写 |
| --- | --- | --- |
| 有真实界面截图 | 用 `@img1` 等平台引用，注明后期叠加秒数、位置和对应口播 | 不让视频模型自行渲染网站/UI 文字 |
| 只有口播/功能描述 | 只写主持人口播和人物画面，不描述具体界面、按钮或页面 | 不编造页面布局、功能名、数据或价格 |
| 有主持人参考 | 用 `@imgN` 按全局图片顺序固定同一人物、服装、场景和机位 | 不换人、不换景、不镜像 |
| 有真实步骤 | 按截图逐张核对可见功能，只讲一个具体任务 | 不添加截图里没有的按钮、菜单或承诺 |

## 三、结构

**必须按原 Higgsfield 网站广告单镜头模板输出**（纯文本字段标签；一镜到底，禁止 `Hard cut to.` / `Cut 1` / `slot` / `board`；禁止 Markdown `#` 标题；不输出内部检查表）：

```text
Style & Mood: Single continuous vertical 9:16 self-filmed shot, phone propped up in a real home/workspace, natural light, lively natural delivery; no cuts and no camera switches.

Subject & Identity: [固定成年主持人，与对应 @imgN 人物参考一致；同一人贯穿全片，绝不重新描述成另一个人]。

Framing: Vertical 9:16, medium shot, creator about two-thirds of the frame, head centered horizontally and vertically with no top headroom and no push to the top edge, eyeline into the lens with phone-camera/selfie energy; hands kept out of the bottom ~15% caption-safe zone.

Setting: [同一真实居家/桌面场景，手机支架自拍视角，自然光；同一场景贯穿全片]。

Action & Delivery: [单人连续对镜头说话，自然手势；英文默认自然美式口音，约每秒 2.4–2.7 个词，连接词稍快、数字/结果/行动号召略慢，不机械匀速；只讲一个任务：遇到的困难 → 输入 → 可见操作 → 结果 → 下一步]。

Spoken Line: "[本段口播逐字台词；用户提供的逐字原样保留；英文用缩略形式和口语短句；不添加未提供的产品事实]"

Post-production Overlay: [仅当有真实截图参考时写：@imgN 作为静态卡片在 0:xx–0:xx 叠加在画面 [位置]，保留主持人脸部，不滚动、不合成虚构界面；无截图时写 No screenshot overlay provided — do not describe any website UI]。

Audio: iPhone front-camera microphone with natural ambient sound of the scene [场景声] low under the voice; no background music; natural lip sync with spoken line.

Hard Bans: No website, no web interface, no app UI, no screen/monitor/browser rendered content on any phone or device screen anywhere in the shot; no on-screen text, no subtitles, no captions, no watermarks, no extra brand logos, no mirror/reflection; [与本次风险匹配的其他负向约束，例如 no invented prices/free tiers/testimonials/guarantees]。
```

关键要求：

1. **单镜头一镜到底**：整片是一条连续镜头；不出现多镜头切换、分格、拼贴或镜头跳变；所有动作在一镜内自然发生。
2. **固定构图**：9:16 中景，人物约占三分之二，头部水平+垂直居中；眼睛看镜头；手部避开底部约 15% 的字幕安全区。
3. **只讲一个任务线**：口播按“遇到的困难 → 输入/开始 → 可见操作 → 结果 → 下一步”展开；短句、缩略形式、口语化；不要一口气念长句或背稿感。
4. **真实截图只在后期叠加**：没有截图时画面不出现具体界面、网站、按钮或屏幕内容；手机/电脑屏幕背向镜头或空白；有截图时只按 `@imgN` 的静态卡片时间/位置说明使用，不让视频模型重绘界面或文字。
5. **产品/界面收尾**：主体镜头不凭空出现未上传的产品图或界面；用户提供真实产品图/截图时，只在收尾镜头按引用展示或通过后期叠加；否则以口播和清晰下一步收束。
6. **声音和语言**：默认英文、美式自然口播（用户强制其他语言时按平台语言规则）；手机前置麦克风+自然场景环境声，默认无音乐；口型与口播同步。

## 四、硬纪律

1. **素材诚实**：没有截图不描述具体 UI、按钮、布局和功能结果；没有给的价格、免费额度、集成或数据一律不编造。
2. **卖点不扩大**：一个功能对应一句可核口播；价值描述必须落到具体可见操作或用户给出的事实，不夸大保证。
3. **结构不输出**（内部推演不输出，但必须输出上面的原 Higgsfield 单镜头模板）：任务线规划、截图时间表和检查表留在内部；最终只输出模板字段正文，不含 Markdown `#` 标题或额外解释。
4. **绝不生成假 UI**：真实网站界面只使用实际上传截图或后期叠加说明；禁止视频模型自己渲染网页、应用界面、浏览器、手机界面或伪造屏幕文字。
5. **主持人与场景一致**：同一人物、发型、服装、场景、机位贯穿全片；不换人、不换景、不中途变装。
6. **口播真实**：禁止 AI 套话和空洞夸赞；无具体证据的形容词删掉，换成具体操作、时间、数字或命名结果；用户逐字台词保留。

## 五、负向约束

- 禁止出现网站、网页、应用界面、可读屏幕、浏览器内容、悬浮按钮或生成 UI；手机屏幕背向或空白。
- 避免 AI 营销套话和空泛词：`literally`、`obsessed`、`game-changer`、`holy grail`、`hits different`、`elevate`、`seamless`、`effortless`、`leverage`、`revolutionary` 等。
- 避免开头寒暄、先自我介绍再进入内容；避免一口气念长句、机械匀速口播。
- 避免换脸、换衣、换房间、镜像反射、可读品牌 logo、水印和未经要求的背景音乐。
- 避免编造价格、免费额度、用户数量、合作品牌、评价、收益或结果保证。
- 避免手部遮挡底部字幕区、多手、多指、畸形手和画面文字乱码。

## 六、交付前自检

- [ ] 输出保留 `Style & Mood` / `Subject & Identity` / `Framing` / `Setting` / `Action & Delivery` / `Spoken Line` / `Post-production Overlay` / `Audio` / `Hard Bans`，无 Markdown `#` 标题、无 Cut 标记。
- [ ] 单镜头 9:16 中景，人物约三分之二、头居中、眼睛看镜头、手避开底部 15% 字幕区。
- [ ] 口播只讲一个任务线，短句口语化；没有虚构页面、价格、免费额度或结果。
- [ ] 没有截图时没有描述界面；有截图时按 `@imgN` 静态叠加说明处理。
- [ ] 含 No website/UI/screen 等硬性禁止句与其他负向约束；手机麦克风环境声、默认无音乐。
- [ ] 含本次风险负向约束，最终仅为模板正文，无内部检查表或解释。
