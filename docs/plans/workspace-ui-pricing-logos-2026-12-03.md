# 工作台可用性 / 模板 / 价格公式 / 模型 Logo 整改计划（2026-12-03）

范围：Aidreamcapes / AIVideosUGC 工作台（共享组件）。本文件记录本轮已执行项与后续排期。

## 1. 引导式交互（已执行一部分）

原则：每一步只给一个"下一步动作"，说明文字不超过一行；靠步骤条与按钮文案表达流程，而不是成段说明。

已完成：
- 作曲器步骤条：当前步骤高亮（实心序号 + 主色描边），四个步骤各有 `title` 说明。
- 底部提示改为单条"下一步"文案（Step 1 添加照片 → Step 2 用 @ 引用 → Step 3 选参数 → Step 4 生成），不再并列多条提示。
- Add media 面板：每个 tab 只保留一句说明；批量选择用 "N selected · R more" 表达额度。

待排期：
- 资产页空状态 + 首次使用引导（1 句 + 1 个主按钮）。
- 图书馆卡片：状态 → 下一步动作（进行中=查看进度、失败=重试、完成=下载）直接出现在卡片上，减少"View details"的二次跳转。
- 全站文案密度审查：超过 2 行的说明折叠为"了解更多"。

## 2. 模板与提示词优化（现状澄清）

| 能力 | 现状 | 缺口 |
|---|---|---|
| 模板卡片 | 代码内置 7 条（`src/lib/workspace-video-templates.ts`），封面复用教程截图 | 封面不是真实案例；无法后台新增；没有分类/搜索/排序 |
| 模板作用 | 套用 type + 比例 + 时长 + 预填提示词 | 不含"模板专属首帧/参考图" |
| 提示词优化 | Wan3.0 优化任务 + skill 文件（`/prompt-optimizations`，可多 skill 选择） | 不是 GPT 文本模型；没有"按模板/按商品事实"的结构化输出 |

后续方案（建议 P1）：
1. 新建 `WorkspaceVideoTemplate` 表（siteId、slug、title、summary、prompt、aspect、duration、coverAssetId、tags、status、sort），运营后台可增删改；查询走 `status=published` 索引。
2. 封面改由站点媒体库选图（不再复用教程截图）。
3. 保持 `workspace-video-templates.ts` 作为离线兜底（无数据时仍可用）。
4. 优化器保留 skill 机制；新增"模板上下文"入参（模板 slug + 商品事实），并记录优化前后的 diff，便于运营评估。

## 3. 参数下拉与价格（部分执行）

已完成：
- 下拉菜单重做：行内 logo + 单行模型名（超长省略）+ 右侧价格/状态；菜单最小宽度 260px，禁用项保留但置灰；移动端不横向溢出。
- 价格公式模块 `src/lib/aidreamcapes-workspace/price-formula.ts` + `scripts/smoke-price-formula.mjs`（11 条断言）。

公式（默认值可配）：
```
video = upstreamUsd/s × seconds × resolutionMult × (nativeAudio ? 1.1 : 1)
        × (1 + min(0.20, 0.02 × max(0, imgRefs + vidRefs − 1)))
        × creditsPerUsd(20) × (1 + margin(0.45))
image = upstreamUsd/img × (1 + 参考图加价) × 20 × 1.45
结果：max(minimum 5, v)，按 rounding 向上取整
```
分辨率系数：480p×1、720p×1.35、1080p×1.8、4k×3.2。

下一步（需批准后落库/生效）：
1. 后台 provider 编辑页增加"按公式计算"按钮：读取 `upstreamCostUsd` → 写入 `priceCredits` 与 `priceVideoDurations`（按 15/30/45… 生成）。
2. 渠道稳定性：给 provider 增加 `stability`（0–1）与 `fallbackRank`，公式输出 `effectiveCredits = base / stability`（稳定渠道可让利，不稳定渠道加价），并支持"最低价优先 / 稳定优先"两个策略。
3. 同步供应商（如 yingling）时自动生成草稿价格，需人工确认后才生效（不经确认不写 `priceCredits`）。

## 4. 模型 Logo 与名称（本轮修复 + 后续）

问题：部分模型组的 `logo` 键为空或与品牌不一致 → 显示字母占位；模型名过长时与 logo 换行；同一模型在不同面板名称不一致。

本轮：
- `ModelLogo` 增加"按名称推断品牌"兜底（seedance/kling/wan/grok/veo/gemini/gpt/minimax）。
- 作曲器模型触发器：logo + 名称单行，超长省略，状态点不再换行。

后续（P1）：
1. 增加 `scripts/audit-model-logos.mjs`：扫描 `PlatformAiModelGroup`，列出 logo 为空/未知的组，输出修复清单。
2. 模型组统一命名规范（品牌 + 系列 + 版本），`displayName` 用于 UI，`model` 保留上游 ID。
3. 后台模型组编辑器给 logo 字段加实时预览与"按名称推荐"。

## 分工（本轮多智能体）

| 工作流 | 负责 | 产物 |
|---|---|---|
| 下拉组件重构 | 子代理 A | `workspace-select.tsx` / `.module.css` |
| 价格公式 | 子代理 B | `price-formula.ts` + smoke |
| Logo 兜底 / 步骤引导 | 主代理 | `model-logo.tsx`、`home-composer.*` |

## 本轮已落地的数据变更（2026-12-03）

- 模型组 20 → 9：删除 7 个禁用组与 4 个空且类型错误的重复组（`gpt-image-2`/`gpt-3.5`/`gpt-5.6`/`wan-3.0` 的 video 行）；审计脚本当前 0 问题。
- 价格草稿：已为 5 个启用且未定价的 provider 写入公式价（Seedance 2.0 = 6s/13、10s/22、15s/33；Grok = 12/20/30；GPT-image 触底 5）。已有价格的 Wan 2.6 未覆盖。
- 模板表：`WorkspaceVideoTemplate` + 迁移 `20261203180000_workspace_video_templates`，已为 `site_aidreamcapes` 落 7 条 published，封面换成真实视频海报；API `GET /api/sites/[siteId]/aivideosugc/video-templates`，选择器优先用库内数据、空表回退内置列表。

## 验证

- `npx tsc --noEmit` 0 error；eslint 0 error。
- `node scripts/smoke-price-formula.mjs` → 11 PASS。
- Playwright：步骤高亮、下一步提示、模型单行、下拉布局、价格提示（见 `reports/workspace-assets-upload-2026-12-03/`）。
