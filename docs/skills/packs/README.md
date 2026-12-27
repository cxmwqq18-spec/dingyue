# SkillPack v1 · 提示词技能包格式规范

> **2026-12-28 更新**：Higgsfield 本地技能运行时已切换为读取 `skills/<slug>/` 下的完整 `SKILL.md` 与 `references/craft.md`（见 `skills/README.md`）。本目录的压缩 pack 保留给历史导入、DB 元数据/兜底和校验脚本使用，不再是 Higgsfield active 技能的最终运行态正文。

本目录是提示词技能的**压缩包/元数据源文件目录**。这里的 `.md` 不会在运行时作为 Higgsfield 完整规范被读取——它们由校验脚本和导入脚本使用，最终写进数据库 `PromptSkill.skillMd` 列；运行态会优先用 `skills/<slug>/` 的完整文件覆盖。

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

## 六、当前技能清单（2026-12-19 Higgsfield 本地技能导入）

见 `manifest.json`，当前 active 10 个（旧 6 个源文件已归档到 `docs/skills/legacy-packs-20261217/`，数据库行 status=retired 保留回滚）：

| slug | title | 适用重点 |
| --- | --- | --- |
| `higgsfield-ugc-product-local` | Product Showcase Video | 产品主角 + 沉默辅助人物 + 画外音，四拍产品演示（默认技能） |
| `higgsfield-ugc-review-local` | Product Review Video | 达人固定人设第一人称口播/探店，八拍节奏与真实手机感 |
| `higgsfield-ugc-tutorial-local` | How-To Demo Video | 实物使用步骤，每拍一个可完成动作与状态承接 |
| `higgsfield-ugc-unboxing-local` | Unboxing Video | 密封包装 → 揭晓 → 产品特写 → 满意收束 |
| `higgsfield-ugc-try-on-local` | Clothing Try-On | 同人试穿、换装硬切、无手微距细节与衣物连续性 |
| `higgsfield-ugc-website-local` | Website Demo Video | 主持人单镜头口播 + 真实截图后期叠加，不生成假 UI |
| `higgsfield-brand-film-local` | Brand Story Video | 电影感品牌片：物理锁定、光线优先级、镜头与声音连续 |
| `higgsfield-ad-multiplier-local` | Multiple Ad Versions | 同基准多版本广告，每版只改一个变量、事实不变 |
| `higgsfield-marketing-adapt-video-local` | Adapt a Reference Ad | 借参考广告说服结构做原创，不复用人物台词镜头 |
| `higgsfield-marketing-hook-variants-local` | Different Video Openings | 只重写开头钩子，保留原片后段与接点 |

> 源包来自 `/Users/a1/Downloads/Higg商业广告视频-本地技能`；同步保留在原仓库 `.agents/skills/higgsfield-*` 供项目开发 agent 按文件夹方式读取/执行。原包中 2 个带本机拼接脚本的技能在网页提示词优化器内只保留文字创作规则。

## 七、语言约定

- **`title` / `summary` 用英文**：`title` 会被前台下拉框直接渲染，站点面向海外流量，必须与工作台其它英文文案一致。
- **正文用中文**：技能正文是注入 system 的内部作业指令，不进入顾客可见界面；用中文便于本地维护与评审。
- 技能正文保持中文，仅作为内部 system 指令。
- 输出语言由优化器平台规则统一控制：**默认英文**；仅当顾客原文明确要求/强制指定其他语言（如中文、法语）时才按指定语言输出；引用图片统一为 `@img1` 等 token。
