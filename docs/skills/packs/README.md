# SkillPack v1 · 提示词技能包格式规范

本目录是提示词技能的**源文件目录**。这里的 `.md` 不会在运行时被读取——它们只由校验脚本和导入脚本使用，最终写进数据库 `PromptSkill.skillMd` 列。

## 一、为什么源文件在仓库、运行态在数据库

| 位置 | 角色 |
| --- | --- |
| `docs/skills/packs/*.md` | 源文件，单一真相，进版本控制，可 review、可 diff |
| `docs/skills/packs/manifest.json` | 清单：slug → 文件 → 版本 → sha256，保证导入幂等 |
| 数据库 `PromptSkill.skillMd` | **唯一运行态来源**，请求时只读这一列 |
| `src/lib/wan30-prompt-skill.ts` | 内置兜底常量，只在 DB 全空时生效 |

请求链路**不读文件、不读远程 URL**。这样做的理由是：外部内容静默变化会让 provider 前缀缓存失效且无法追溯版本，也会让内容变更绕过上线审批。

## 二、文件格式

```markdown
---
name: <slug，必须与 slug 一致>
title: <前台下拉框显示名，6-14 个汉字>
slug: <^[a-z0-9][a-z0-9-]{1,63}$>
summary: <一句话说明覆盖范围>
version: <^[a-z0-9-]+-\d{4}-\d{2}-\d{2}-v\d+$>
appliesTo: [general, product_ad]        # 可选，仅作编写提示，见第五节
sourceRefs: [catalog-presets.md]        # 可选，溯源
---

# <标题>

## 一、适用判断
## 二、输入模式
## 三、结构
## 四、硬纪律
## 五、负向约束
## 六、交付前自检
## 七、示例（可选，最多 2 条）
```

### 硬性规则

| 规则 | 阈值 |
| --- | --- |
| 文件字符数 | 200–60000（数据库与优化器同一限制） |
| 正文建议长度 | 3000–15000 |
| 六个必需章节 | 一～六必须存在，标题需以对应中文数字开头 |
| `name` | 必须等于 `slug` |
| `version` | 内容变更必须自增，否则前缀缓存会命中旧内容 |
| 三条必备纪律 | 文中必须出现 `素材诚实`、`卖点不扩大`、`结构不输出` |

### 禁用内容（校验脚本会拦截）

`get_preset_instructions`、`prompt.ref`、`sandbox_exec`、`seedance_`、`gpt_image_`、`nano_banana`、`seedream_`、`credits`。

原因：这些是外部平台的工具名、模型名与计费名词。技能正文会被注入 system 指令，出现这些词会让模型误以为它拥有那些工具或模型，并把内部术语漏进顾客可见的结果。模型一律用「生成模型」「视频模型」这类中性说法。

## 三、内容要求

技能正文是**给提示词优化器看的内部作业指令**。它要回答四件事：

1. **什么时候用得上**（适用判断与反向条件）
2. **要先判断什么**（输入模式：无图 / 单图 / 多图 / 首帧 / 首尾帧）
3. **按什么结构和顺序组织内容**（结构）
4. **哪些事绝对不能做**（硬纪律、负向约束、自检）

不要把成品话术写进技能。技能负责「怎么想」，最终那段可直接粘贴的提示词（语言跟随顾客输入）仍由优化器现场生成。

## 四、authoring 流程

```bash
# 1. 写完或改完文件后，先做结构与禁用词校验
node scripts/validate-prompt-skills.mjs

# 2. 结构通过后，把新的 sha256 写回 manifest
node scripts/validate-prompt-skills.mjs --write-hashes

# 3. 看导入计划（对比数据库现有行，不写库）
node scripts/import-prompt-skills.mjs

# 4. 本地落库
node scripts/import-prompt-skills.mjs --apply-local

# 5. 生产落库（需站主批准后执行）
DATABASE_TARGET=production node scripts/import-prompt-skills.mjs --apply-production
```

## 五、`appliesTo` 是提示，不是运行时约束

`PromptSkill` 表没有「适用视频类型」列，因此 `appliesTo` **不会在运行时被强制**。它只是给作者和评审看的提示，说明这条技能主要在哪些视频类型下有意义；校验脚本只检查其中的 id 是否合法。

如果将来确实要按视频类型强制筛选，需要先给表加列，并同步修改 `listActivePromptSkills`，那属于另一轮变更。

## 六、当前技能清单

见 `manifest.json`。首批 5 个：

| slug | title | 适用重点 |
| --- | --- | --- |
| `product-shot-catalog` | Product shot catalog | 商品镜头意图与动效档位 |
| `ugc-creator-video` | UGC creator video | 六形态选型与真实性闸门 |
| `faceless-explainer` | Faceless explainer | 频道类型与逐句配音配额 |
| `reel-typography` | Reel typography | 字幕与文字特效的取值优先级 |
| `post-looks` | Post looks | 只改一维的负向约束模板 |
| `ad-campaign` | Video ad campaign | 广告片的钩子/证明/CTA 与事实分层 |

## 七、语言约定

- **`title` / `summary` 用英文**：`title` 会被前台下拉框直接渲染，站点面向海外流量，必须与工作台其它英文文案一致。
- **正文用中文**：技能正文是注入 system 的内部作业指令，不进入顾客可见界面；用中文便于本地维护与评审。
- 输出语言跟随顾客输入：英文输入出英文提示词、中文输入出中文提示词；技能正文本身保持中文。
