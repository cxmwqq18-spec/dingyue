> **2026-12-28 更新（Full Skill 读取）**：工作台当前 10 个 active 技能运行时读取仓库 `skills/<slug>/` 下的完整 `SKILL.md` + `references/craft.md`，由 `src/lib/prompt-skill-files.ts` 按白名单加载并由 `src/lib/prompt-skills.ts` 注入；数据库 `PromptSkill` 行只负责激活状态、默认选择、排序与展示文案。`docs/skills/packs/*.md` 保留为历史压缩包/元数据来源，不再作为 Higgsfield 运行态正文。
>
> **2026-12-19**：工作台已切换到 10 个 Higgsfield 本地技能，默认 `higgsfield-ugc-product-local`，旧 6 套技能行已标记 `retired` 隐藏。下方历史段落保留作为旧 6 套技能时期的记录。

# 本站视频提示词技能库（Skill Library）

本文档是「AI 视频工作台提示词优化」所用技能库的总索引，说明技能库的真实运行机制、现有技能、候选技能，以及新增技能的标准流程。所有技能资料文档放在本目录下。

## 一、技能库是什么

本站的「技能」不是文件夹形式的 `SKILL.md`，而是数据库里的一行 `PromptSkill` 记录。它被注入到提示词优化器的 system 指令里，决定优化器按什么纪律、什么结构去改写顾客输入的视频提示词。

| 项目 | 位置 |
| --- | --- |
| 数据模型 | `prisma/schema.prisma` → `model PromptSkill`（`siteId + slug` 唯一） |
| 读取与解析 | `src/lib/prompt-skills.ts` → `listActivePromptSkills` / `resolvePromptSkill` |
| system 前缀注入 | `src/lib/wan30-video-prompt-optimizer.ts` → `WAN30_OPTIMIZER_SYSTEM_PREFIX + skill.skillMd` |
| 内置兜底技能 | `src/lib/wan30-prompt-skill.ts`（`WAN30_PROMPT_SKILL_MD`，版本 `wan30-skill-2026-11-09`） |
| 列技能接口 | `GET /api/sites/[siteId]/aivideosugc/prompt-skills` |
| 优化接口 | `POST /api/sites/[siteId]/aivideosugc/prompt-optimizations`，请求体可选 `skillSlug` |
| 前台选择器 | `src/components/aidreamcapes-workspace/home-composer.tsx`（`promptSkills.length > 1` 时才出现 `Skill` 下拉框） |
| 落库脚本 | `scripts/seed-aidreamcapes-prompt-skill-local.mjs` / `-production.mjs` |

## 二、硬性约束（新增技能前必须知道）

1. **`skillMd` 长度 200–60000 字符。**短于 200 或超过 60000 会被判定为 `wan30_prompt_optimization_skill_invalid`，直接拒绝任务（`wan30-video-prompt-optimizer.ts:73`）。
2. **`version` 必须随 `skillMd` 变更自增。**provider 侧是按前缀缓存的，版本不变会命中旧缓存；种子脚本用 `updatedAt` 做 CAS 校验。
3. **`status` 只有 `active` / `retired`。**`resolvePromptSkill` 只认 `active`；全部 retired 时回落到内置常量，行为等价于上线前。
4. **站点默认技能 `isDefault` 只能有一个在生效路径上。**解析顺序是：请求指定的 `slug` → 站点 `isDefault` → 该站点最早创建的 active 技能 → 内置常量。
5. **active 技能超过 1 个，顾客前台会出现 Skill 下拉框。**这是用户可见变更，按仓库审批闸门必须先取得站主同意才能落库。
6. **`skillMd` 是内部指令，不是给顾客看的文案。**它只进入 system prompt，不得包含面向顾客的宣传语，也不得出现在前端可见位置。

## 三、现有技能

**内置默认（唯一 `isDefault`）**

| slug | 标题 | 覆盖内容 | 状态 |
| --- | --- | --- | --- |
| `wan30-ecommerce` | General product video | 通义万相 Wan3.0 七段式（风格基调 / 总体目标 / 商品与参考 / 场景光线 / 时间轴镜头 / 声音 / 约束负向），含素材诚实、物理可信、卖点不扩大三条纪律 | 已落库（站点默认），原文固定在 `src/lib/wan30-prompt-skill.ts` |

**新增（本地已落库，生产未 apply，`isDefault=false`）**

| slug | title | 覆盖内容 | 字符数 |
| --- | --- | --- | --- |
| `product-shot-catalog` | Product shot catalog | 商业意图 → 镜头类型 → 动效档位 → 保留项 | 4074 |
| `ugc-creator-video` | UGC creator video | 六形态选型 + 真实性闸门 + 口播节奏 | 3770 |
| `faceless-explainer` | Faceless explainer | 频道类型 + 逐句配音配额 + 画面块对齐 | 3540 |
| `reel-typography` | Reel typography | 效果选型 + 取值优先级 + 遮挡规则 | 3091 |
| `post-looks` | Post looks | 只改一维 + 保留项模板 + 分层出场 | 3075 |
| `ad-campaign` | Video ad campaign | 钩子档位 + 单一卖点与证明 + CTA 档位 + 事实三层 | 4120 |

`title` 是前台下拉框直接渲染的文案，因此全部使用英文，与工作台其它界面文案一致（站点面向海外流量）。技能正文仍为中文：它是注入 system 的内部作业指令，不进入顾客可见界面。

**输出语言跟随顾客输入**：英文输入出英文提示词，中文输入出中文提示词，品牌名与逐字台词不翻译。这条由 system 前缀 + 各技能「硬纪律」里的语言条目共同保证。

新增技能的源文件在 `docs/skills/packs/`，由 `scripts/import-prompt-skills.mjs` 写入数据库；请求链路不读这些文件。

**站点范围**：技能按站点隔离，当前只维护 `site_aidreamcapes`（aivideosugc）一套。`site_dreamshoot` 不导入，两个站点互相看不到对方的技能。

## 四、候选技能（已本地落库，生产待批准）

来源为 `docs/skills/higgsfield-library-20261211/` 这批 Higgsfield 命令原文。按「与本站商品视频场景的相关度 + 是否落在 60000 字符内」筛选后合并为 7 个候选，详见 `skill-candidates.md`。

**当前进度（2026-12-11）**：首批 5 个已写成固定格式源文件并通过校验，已 apply 到本地 `dingyue_local` 库（`site_aidreamcapes`），生产库**未改动**。落库后站点共有 6 条技能，默认仍是 `wan30-ecommerce`。

| 优先级 | 候选 slug | title | 内容来源 | 状态 |
| --- | --- | --- | --- | --- |
| P0 | `product-shot-catalog` | Product shot catalog | 53 个产品预设 | 已本地落库（4074 字符） |
| P0 | `ugc-creator-video` | UGC creator video | `/ugc-video` 六形态 + 4 个快捷命令 | 已本地落库（3770 字符） |
| P0 | `faceless-explainer` | Faceless explainer | `/faceless-video` + 2 个风格快捷命令 | 已本地落库（3540 字符） |
| P1 | `reel-typography` | Reel typography | `/reel-effects` 家族 8 项 | 已本地落库（3091 字符） |
| P1 | `post-looks` | Post looks | `/grade-hf`、`/lighting-hf`、`/layer-reveal-hf` | 已本地落库（3075 字符） |
| P1 | `ad-campaign` | Video ad campaign | `/ad-multiplier`、`/marketing-adapt-video`、`/marketing-campaign-manager`、`/marketing-research-to-ads` 等 10 项 | 已本地落库（4120 字符） |
| P2 | `static-ad-campaign` | — | `/marketing-*` 9 项 + `/ads-studio` | 不导入：目标是静态图广告，与「视频提示词改写」弱相关 |
| P2 | `character-sequences` | — | 17 个角色预设 | 不导入：题材与站点业务不匹配 |

## 五、新增技能的流程

1. **确认落点。**决定是新增独立技能，还是并进现有技能；一个技能只解决一类任务，不要把「商品图镜头」和「口播字幕」塞进同一条 `skillMd`。
2. **写源文件。**在 `docs/skills/packs/<slug>.md` 按 SkillPack v1 格式写，见 `packs/README.md`。
3. **跑校验。**`node scripts/validate-prompt-skills.mjs`；结构通过后 `--write-hashes` 回写 sha256。
4. **看计划。**`node scripts/import-prompt-skills.mjs`（默认只读，打印将新增/更新/跳过的条目）。
5. **本地落库。**`node scripts/import-prompt-skills.mjs --apply-local`，再跑一次计划确认全部 `noop`（幂等）。
6. **本地验证。**`node scripts/verify-prompt-skills.mjs`：默认唯一、列表顺序、内容与 manifest 一致、slug 解析、retire 回落演练（事务回滚）、站点隔离。
7. **取得审批。**active 技能变成 2 个以上时，顾客前台会出现 Skill 下拉框，属于用户可见变更，需站主明确同意后才能在生产 apply。
8. **生产落库。**`DATABASE_TARGET=production DINGYUE_ENV=production node scripts/import-prompt-skills.mjs --apply-production`。
9. **准备回退。**回退方式是把该行 `status` 改成 `retired`，不是删行、不是切快照。

## 六、后台管理页：当前决定不做

一度规划过 `/site/[siteSlug]/admin/prompt-skills`（只读列表 + 启停 + 设默认 + 审计），结论是**现在不做**。原因：

- 技能改动是月级频率，只有 6 行数据，脚本已经覆盖。
- `skillMd` 是注入 system 的指令，后台自由编辑等于开了一个绕过审批改线上模型行为的入口。
- 真要做的时机是：非工程人员要维护技能、需要在不发代码的情况频繁调默认、或需要回答「谁改了默认技能」。

若将来要做，定位是：独立页 + 仅「启停 / 设默认」两个写操作 + 写 `AuditLog`，不提供正文编辑器。

## 七、文档索引

| 文件 | 内容 |
| --- | --- |
| `USAGE.md` | **使用手册（给运营/客服/自己人）**：7 个技能怎么选、4 步操作、7 个线上实测案例、常见问题 |
| `packs/README.md` | **SkillPack v1 格式规范**：文件结构、必备章节、长度与禁用词、authoring 命令 |
| `packs/manifest.json` | 技能清单：slug → 文件 → 版本 → sha256 |
| `higgsfield-library-20261211/README.md` | 资料集来源、抽取方式、120 项统计与适配判断、已知缺件 |
| `higgsfield-library-20261211/catalog-workflows.md` | 50 个工作流类命令逐条卡片（功能 / 怎么用 / 产出参数 / 借鉴点） |
| `higgsfield-library-20261211/catalog-presets.md` | 70 个预设类命令逐条卡片（53 产品 + 17 角色） |
| `higgsfield-library-20261211/skill-candidates.md` | 7 个候选技能的设计稿：slug、范围、章节骨架、字符预算、落库与验收 |
| `higgsfield-library-20261211/import-plan.md` | **导入实现方案**：触发链路现状、SkillPack v1 固定格式、四步导入管道、远程读取取舍、分阶段实施与验收矩阵 |
