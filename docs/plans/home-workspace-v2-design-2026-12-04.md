# 工作台 Home 与作品卡片改版设计（2026-12-04）

状态：**已按推荐默认值实施 P0–P3（2026-12-04）**；剩余项见文末“实施记录”。

---

## 1. 背景与目标

站主反馈（截图 1–7）：

1. Home 的 Recent videos / 图书馆卡片会**一直转圈**（“Loading preview / Preparing your upload”），有时视频直接消失；转圈样式和颜色与暗色主题不搭。
2. 暗色主题的**青绿色强调色不好看**，希望改成参考站那种**朴素边框 + 少量强调色**的风格。
3. Home 下方这些块**没有有效内链**，应该删掉：
   - 模板胶囊行（Product video ad for your store / TikTok ad …）
   - “Start in one line”四个入口
   - “AI Models”三张模型卡
4. Home 底部改为**精选视频（案例）**，默认展示 **20 个**，作为“看案例 → 直接套用”的入口。
5. 借鉴 liblib.tv：Home 允许两种最常见创作方式：
   - **爆款视频复刻**（选一个案例视频，按其结构/提示词复刻）
   - **使用技能**（提示词模板包 / skill，可选）
6. 当前只有一个 “Product video” 控件，功能太窄，需要更完整的创作入口。

目标：
- 卡片永远有明确的“加载中 / 失败 / 不可用”状态，**不允许无限转圈**。
- 暗色主题改为中性色 + 细边框 + 少量强调色。
- Home 收敛为：**创作区（含两种模式）+ 精选案例（20 个）**。
- 技能与复刻都复用现有模板/技能数据，不新增重复体系。

---

## 2. 现状诊断

| 现象 | 根因（代码级） |
|---|---|
| 卡片一直转圈 | `src/app/api/local-assets/[...path]/route.ts` 在文件缺失时返回 **200 + SVG 占位图**（青色圆弧 + “Loading preview”）。`<img>` 因此永远不触发 `onError`，卡片停留在占位图 |
| 视频“消失” | 任务媒体 URL 指向本地缺失文件；`?poster=1` 取不到帧时同样落到占位图 |
| 颜色不搭 | 占位图写死青色 `#22d3ee` 系；暗色主题的 `--purple` 被改成 `#34d3b2`（青绿），面积过大（步骤徽标、边框、按钮） |
| Home 冗余 | `workspace.tsx:2487` 模板胶囊（`quickPrompts`）、`2489` Start in one line、`2502` AI Models 均为静态入口，部分链接无实际目标 |
| 创作入口窄 | 只有一个 `Product video` 模板按钮 + Optimize；没有“复刻/技能”两类选择 |
| 案例缺位 | 没有面向 Home 的精选案例数据源；`/templates` 仅对部分站点可用 |

---

## 3. 视觉规范（暗色）

原则：**中性深色 + 细边框 + 单一低饱和强调色**，强调色只用于主按钮与焦点，不用大面积填充。

| Token | 亮色 | 暗色（新） |
|---|---|---|
| `--canvas` | `#f6f7fb` | `#0f1115` |
| `--surface` | `#ffffff` | `#171a20` |
| `--surface-2` | `#f3f4f6` | `#1e222a` |
| `--line` | `#e3e6ec` | `#2a2f3a` |
| `--line-strong` | `#cfd4dd` | `#3a4150` |
| `--ink` | `#101623` | `#e9ecf2` |
| `--muted` | `#73777d` | `#9aa1ad` |
| `--accent` | `#6b4dff` | `#a394ff`（柔和紫罗兰，仅 CTA/焦点/选中描边） |

规则：
- 步骤徽标：**描边 + 文字**，当前步骤仅描边变 accent，不整块填充。
- 主按钮（Generate）：实心 accent；其余按钮一律 `surface + 1px line`。
- 状态色：成功 `#3ecf8e`（仅小圆点/文字），失败 `#f97066`，警告 `#f5b544`；不用于大面积背景。
- 卡片：`1px var(--line)`，hover 只加深边框，不加彩色光晕。
- 占位/骨架：中性灰渐变，禁止彩色圆弧。

---

## 4. 卡片加载与失败态（问题 1）

### 4.1 服务端
- `/api/local-assets/*`：文件缺失 → **404**（不再返回占位 SVG）。
- 输出视频：`?poster=1` 取帧失败 → 404，并写 `previewStatus=failed` 到缓存层（已有 `previewStatus` 字段可复用）。
- 任务媒体解析：若 `finalUrl` 不存在，明确返回 `mediaStatus: "missing"`。

### 4.2 客户端状态机

```
idle → loading(骨架, 最多 8s) → ready
                         ↘ failed(静态占位 + Retry/Download)
```

- 骨架：中性灰渐变 + 居中图标，**无文字转圈**；超过 8s 自动转 `failed`，不无限等待。
- `failed` 占位：`1px line` 边框 + 图标 + 一行 “Preview unavailable” + `Retry preview`。
- 视频卡：poster 失败时显示首帧参考图；参考图也失败则显示 `failed` 占位，但**播放按钮与下载仍可用**（用 `finalUrl`）。
- 图书馆与 Home 的 Recent videos 共用同一张卡片组件与状态机。

### 4.3 验收
- 断网 / 删除本地媒体文件后，卡片在 8s 内进入 `failed`，无持续动画。
- 任何卡片不出现彩色圆弧占位。

---

## 5. Home 结构改版

### 5.1 删除
- 模板胶囊行（`quickPrompts`）
- “Start in one line” 四入口
- “AI Models” 三卡

### 5.2 新结构

```
Hello, {name}
┌──────────────────────────────────────────────────────┐
│ AI Video | Text to Video | AI Image                  │
│ ① 添加照片 ② @ 引用 ③ 设置 ④ 生成                     │
│ [ ✨ 爆款复刻 ] [ 🧩 使用技能 ]   ← 两种创作方式       │
│   （选中后展开对应选择器）                             │
│ 参考图行 + 提示词输入框                                │
│ 参数行（模型/比例/时长/分辨率） 费用  [Generate]       │
└──────────────────────────────────────────────────────┘

精选案例  (20)
[分类 chips: 全部 | 电商 | 口播 | 剧情 | 生活 | 教程]
[卡片 × 20，4 列网格，封面 + 标题 + 作者 + 时长 + “用这个复刻”]

Recent videos（最多 3 张，保留）
```

### 5.3 精选案例卡片
- 封面 9:16，`object-fit: cover`；hover 播放预览（静音、1 次循环），键盘可达。
- 信息：标题、作者/来源、时长、标签。
- 主操作：`Use this video` → 进入复刻模式并预填。
- 空/失败：中性占位 + 标题，不转圈。

---

## 6. 两种创作方式

### 6.1 爆款视频复刻（Recreate）

流程：
1. 点击 `✨ 爆款复刻` 或案例卡 `Use this video`。
2. 弹出选择器（复用案例网格，带搜索/分类），选中后：
   - 预填提示词：案例的 `promptTemplate`（可编辑）
   - 自动带上建议参考帧（若案例配置了 `referenceFrames`）
   - 显示 `Recreating: {title}` 标签，可一键清除
3. 生成时把 `sourceCuratedId` 写入任务输入，便于统计与回溯。

注意：不直接搬运原视频内容；只复用“结构/镜头语言/提示词”，避免版权风险（文案明确）。

### 6.2 使用技能（Skill）

- 入口 `🧩 使用技能` → 右侧/弹层列表（分类 + 搜索），每项展示：名称、一句话说明、适用类型、示例提示词片段。
- 选中后：
  - 技能作为“提示词模板包”注入：生成时传给提示词优化/生成流程（复用现有 `promptSkills` / `skillSlug`）
  - 提示词框上方显示 `Skill: {name}` 标签，可移除
- 与现有 Optimize 的关系：技能 = 生成侧模板；Optimize = 一次性改写。两者可叠加，UI 上明确区分。

### 6.3 自由创作
- 默认模式；不选复刻/技能时与现在一致。

---

## 7. 数据与接口

### 7.1 精选案例
新表 `WorkspaceCuratedVideo`（推荐，便于运营）：

| 字段 | 说明 |
|---|---|
| id, siteId, slug | 唯一 |
| title, creator | 展示 |
| coverPath, videoPath | 封面 / 预览视频 |
| durationSeconds, aspect | 元信息 |
| tags String[] | 分类 |
| promptTemplate | 复刻用提示词 |
| referenceFrames String[] | 可选参考帧 |
| status draft/published, sortOrder | 上下架 |

接口：`GET /api/sites/[siteId]/aivideosugc/curated-videos?limit=20&tag=`；空表时回退到现有 inspirations / 模板数据（保证不空白）。

### 7.2 技能
复用现有 `prompt-skills`（`promptSkills` 已注入作曲家）。新增：
- `GET /api/sites/[siteId]/aivideosugc/skills`（若现有接口只返回名称/摘要，则补 `examplePrompt`、`category`）
- 生成入参新增 `skillSlug`、`sourceCuratedId`（仅记录，不改变上游协议）。

### 7.3 与现有模板的关系
- `WorkspaceVideoTemplate`（7 条，已入库）继续作为“视频类型模板”，收进“设置”区域或技能列表的一个分类，不再单独占一行控件。
- 案例（Curated）≠ 模板（Template）：案例是“看+复刻”，模板是“参数预设”。

---

## 8. 分阶段实施

| 阶段 | 内容 | 验收 |
|---|---|---|
| P0（1 天） | 卡片状态机 + 服务端 404 + 中性骨架；暗色 token 与强调色收敛；删除 Home 三个冗余块 | 无无限转圈；暗色无青绿大面积；Home 只剩创作区 + Recent |
| P1（2 天） | 精选案例表 + 20 条种子 + 接口 + Home 网格 | 20 张案例可浏览、可复刻、分类筛选 |
| P2（2 天） | 复刻模式（选择器 + 预填 + 标签 + 入参） | 选案例 → 提示词/参考帧就位 → 生成前确认 |
| P3（2 天） | 技能模式（列表 + 分类 + 注入 + 标签） | 选技能 → 生成/优化使用该 skill |
| P4 | 移动端与无障碍；案例 hover 预览；埋点 | 390px 无溢出；键盘可达 |

风险与回滚：
- 配色属于全局 token，改动前保留旧变量快照，回滚只需恢复 `workspace.module.css` 的 token 段。
- 精选案例为空时回退现有数据，不影响 Home 可用性。
- 复刻只写提示词/参考帧，不改变生成协议；失败可一键清除。

---

## 9. 需要站主确认

1. **强调色**：暗色采用「中性灰 + 柔和紫罗兰 `#a394ff`」是否符合预期？（备选：暖沙金 `#e0b070`）
2. **精选案例数据来源**：新建运营表（推荐，可控）还是先用现有 inspirations 数据？
3. **20 个案例的分类**：电商 / 口播 / 剧情 / 生活 / 教程，是否合适？
4. 复刻是否允许带“参考帧”（会占用参考图额度）？默认带 1 张还是不带？
5. Home 的 “Recent videos” 是否保留 3 张？

确认后按 P0 → P4 执行，每阶段交付前后对比与可复现验证。


---

## 实施记录（2026-12-04）

已落地：
- P0：缺失媒体 404 + 卡片 `Preview unavailable` 回退；暗色中性 token + 柔和紫罗兰；步骤徽标改描边；删除 Home 三个冗余块。
- P1：`WorkspaceCuratedVideo` 表/迁移/20 条种子/接口；Home `Featured videos` 网格 + 标签筛选 + `Use this video`。
- P2：`Recreate a hit` 弹层（20 个案例）→ 预填提示词 + 1 张参考帧 + `Recreating` 标签。
- P3：`Skills` 弹层（标题/摘要/默认标记）→ 设置 `skillSlug` + `Skill` 标签，支持 No skill 清除。

待后续：
- 案例与技能的分类计数/搜索；案例后台 CRUD；多参考帧选择；埋点；移动端案例网格微调。
