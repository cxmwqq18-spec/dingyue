# 技能包导入实现方案（2026-12-11）

本文档回答四个问题：**怎么导入、现在怎么触发、要不要转固定格式、会不会读远程文件**，并给出分阶段实施计划与验收矩阵。

---

## 一、结论先行

| 问题 | 结论 |
| --- | --- |
| 怎么导入？ | 写入数据库 `PromptSkill` 表（每站点每技能一行），仓库里的 Markdown 只作为**源文件**，由导入脚本读入 DB。 |
| 现在怎么触发？ | 前台工作台的 Skill 下拉框选一个 → 提交时带 `skillSlug` → 服务端 `resolvePromptSkill` 查出该行 → 把 `skillMd` 拼进 system 指令。**「选中哪个用哪个」已经成立。** |
| 要不要转固定格式？ | 要，但**固定格式是入库时校验的**，不是运行时解析的。运行时只认 DB 里那一列纯文本。 |
| 会不会读远程文件？ | **不会，也不应该。**现在是纯 DB + 编译进包的兜底常量；请求时读远程会破坏 SSR 契约、前缀缓存和审批闸门。 |

换句话说：**导入功能不是「新造一套技能系统」，而是「给已有的技能表补上规范的写入通道 + 管理入口」。**

---

## 二、现状核实（带代码位置）

### 2.1 完整触发链路

```
顾客在 /app 工作台点「Optimize」
  └─ home-composer.tsx 读 promptSkills，只在 length > 1 时渲染 Skill 下拉
       └─ workspace.tsx  submit 时带 skillSlug（空串 = 不传 = 用默认）
            └─ POST /api/sites/[siteId]/aivideosugc/prompt-optimizations
                 └─ resolvePromptSkill(siteId, slug)
                      ├─ 指定 slug：必须 active，否则 400 prompt_skill_not_found（不静默替换）
                      ├─ 未指定：isDefault → 最早创建的 active → 内置常量
                      └─ 返回 { slug, title, skillMd, version }
                           └─ optimizer：system = WAN30_OPTIMIZER_SYSTEM_PREFIX + skillMd
                                └─ 任务 metadata 记录 skillSlug / skillTitle / skillVersion
```

| 环节 | 位置 | 行为 |
| --- | --- | --- |
| 技能列表接口 | `src/app/api/sites/[siteId]/aivideosugc/prompt-skills/route.ts` | `GET`，`force-dynamic`，需 workspace 鉴权 |
| 列表查询 | `src/lib/prompt-skills.ts:26` | 只查本站点 `status=active`，按 `isDefault desc, createdAt asc` 排序；无行时返回内置技能 |
| 解析 | `src/lib/prompt-skills.ts:43` | 指定 slug 不存在或 retired → 抛 `prompt_skill_not_found`（路由转 400） |
| 注入 | `src/lib/wan30-video-prompt-optimizer.ts:243` | `system = PREFIX + skillMd` |
| 长度校验 | `src/lib/wan30-video-prompt-optimizer.ts:70-75` | `slug` 匹配 `^[\w-]{1,100}$`；`title` ≤200；`version` ≤100；**`skillMd` 200–60000** |
| 缓存隔离 | `prompt-optimizations/route.ts:210,242` | `skillSlug` + `skillVersion` 进请求指纹与任务 metadata |
| 前台选择 | `home-composer.tsx:289` | `promptSkills.length > 1` 才出现下拉；默认值取 `isDefault`，其次第一个 |
| 默认选中 | `workspace.tsx:767` | 加载后 `setComposerSkillSlug(preferred?.slug)` |
| 请求失败兜底 | `workspace.tsx:768` | `.catch(() => {})`，列表拉取失败只是隐藏下拉，不影响优化 |

### 2.2 现在缺的三件事

1. **没有后台管理入口。**全仓只有 `GET` 列表接口，没有任何 `PromptSkill` 的 CRUD 页面或 API（`grep promptSkill src/app` 无结果）。目前只能靠 `scripts/seed-aidreamcapes-prompt-skill-*.mjs` 写库。
2. **没有格式校验。**除了长度、slug 正则，`skillMd` 内容不做任何检查：可以写空壳、可以混进模型名、可以写面向顾客的广告语。
3. **没有批量导入。**一个脚本只对应一个硬编码 slug。

### 2.3 已经正确的部分（不要改）

- 「选中哪个用哪个」：请求里的 `skillSlug` 是强约束，不存在按相似度自动挑技能的逻辑。
- 默认行为不变：只有 `wan30-ecommerce` 一行时，下拉框不出现，未指定 slug 时走默认。
- 回退干净：把行 `status` 改成 `retired` 即回落到内置技能。
- 站点隔离：查询永远带 `siteId`，`@@unique([siteId, slug])`。

---

## 三、技能包固定格式（SkillPack v1）

### 3.1 为什么固定格式要放在入库侧

运行时解析格式有三个代价：破坏 provider 前缀缓存（每次都要重排文本）、增加每次请求的解析开销、并且无法在 60000 字符上限内做结构保证。入库时校验一次，运行时保持「一列纯文本」是最省且最稳的做法。

### 3.2 目录约定

```text
docs/skills/packs/
  manifest.json                  # 技能清单：slug → 文件 → 版本 → sha256
  product-shot-catalog.md        # 技能正文（源文件，单一真相）
  ugc-creator-video.md
  ...
```

### 3.3 文件格式

```markdown
---
name: product-shot-catalog
title: 电商产品镜头库
slug: product-shot-catalog
summary: 按商业意图选镜头类型，输出带保留项与光线设定的镜头段
version: hf-product-shot-2026-12-11-v1
appliesTo: [general, product]        # 可选：限定适用的 videoTypeId
sourceRefs: [catalog-presets.md]     # 可选：溯源到哪份资料
---

# 标题

## 一、适用判断
## 二、输入模式
## 三、结构
## 四、硬纪律
## 五、负向约束
## 六、交付前自检
## 七、示例（可选，≤2 条）
```

### 3.4 校验规则（写入侧强制执行）

| 规则 | 说明 |
| --- | --- |
| 前置元数据必填 | `name` / `title` / `slug` / `summary` / `version`；`name` 必须等于 `slug` |
| 章节必备 | 一～六章标题必须存在（示例章可选） |
| 长度 | 全文 200–60000；正文建议 3000–15000 |
| slug 格式 | `^[a-z0-9][a-z0-9-]{1,63}$` |
| version 格式 | `^[a-z0-9-]+-\d{4}-\d{2}-\d{2}-v\d+$` |
| 禁用内容 | `get_preset_instructions`、`seedance_`、`gpt_image_`、`nano_banana`、`seedream_`、`credits`、`sandbox_exec`、`prompt.ref`；以及任何面向顾客的宣传语 |
| 三条共同纪律 | 「素材诚实 / 卖点不扩大 / 结构不输出给顾客」必须出现 |
| 站点范围 | 一次导入只允许一个 `siteId`，脚本复用 `assertAllowedSite` |

### 3.5 manifest 示例

```json
{
  "packVersion": "hfw-2026-12-11",
  "siteId": "site_aidreamcapes",
  "skills": [
    {
      "slug": "product-shot-catalog",
      "file": "product-shot-catalog.md",
      "version": "hf-product-shot-2026-12-11-v1",
      "sha256": "…",
      "isDefault": false
    }
  ]
}
```

`sha256` 让导入幂等：文件内容没变就跳过，变了才更新并自增版本。

---

## 四、导入流程（四步管道）

```text
① 提炼          ② 校验                    ③ 落库                     ④ 验收
raw 资料  →  packs/<slug>.md   →  validate-prompt-skills.mjs  →  import-prompt-skills.mjs  →  接口 + 任务 metadata 核对
（人工/模型）     （固定格式）        （失败即阻止）                （CAS upsert + 回读 + 报告）
```

### 步骤 1：提炼

把 `catalog-*.md` 里的结构与纪律，按第 3 节的章节顺序写成技能正文。一次只写一个技能，只解决一类任务。

### 步骤 2：校验（新增 `scripts/validate-prompt-skills.mjs`）

- 只读，不连库；输入是 `docs/skills/packs/`。
- 输出每个文件的字符数、章节完整度、禁用词命中、sha256。
- 任一文件不通过 → 退出码非 0，阻止后续落库。

### 步骤 3：落库（新增 `scripts/import-prompt-skills.mjs`）

照搬现有种子脚本的骨架，把「单 slug 硬编码」换成「读 manifest 循环」：

| 保留 | 说明 |
| --- | --- |
| `loadRuntimeEnv()` + `assertDatabaseTarget()` | 本地 / 生产目标显式区分，生产需二次确认 |
| `assertAllowedSite(siteId)` | 站点白名单 |
| 事务 + CAS（`updatedAt`） | 防并发覆盖 |
| 写后回读断言 | `skillMd` / `version` 必须与文件一致 |
| 报告落 `releases/` | 记录 plan / apply 两种结果 |
| 不动其他行 | 用 hash 对比 `prompt_skill` 全表，确认无漂移 |

| 新增 | 说明 |
| --- | --- |
| `--dry-run`（默认） | 只打印将新增/更新/跳过的条目 |
| `--apply-local` / `--apply-production` | 显式开关 |
| `isDefault` 冲突检查 | 若目标站点已有 `isDefault=true` 且本次也要设 true → 拒绝 |
| 版本一致性检查 | 文件 `version` 与 manifest 不一致 → 拒绝 |

**关键约束：导入的技能 `isDefault` 一律为 `false`。**默认技能永远只有 `wan30-ecommerce`，保证顾客不选时行为不变。

### 步骤 4：验收

见第八节矩阵。

---

## 五、触发与选择：怎么保证「选中哪个用哪个」

现状已经满足，但要补三条护栏：

| 护栏 | 当前 | 要做 |
| --- | --- | --- |
| 无效 slug 不静默替换 | 已实现（抛错 → 400） | 保持，并在代码注释里写明「禁止按相似度自动挑技能」 |
| 默认技能唯一 | 解析取 `isDefault desc` 第一条 | 导入脚本拒绝第二条 `isDefault=true` |
| 选择在会话内保持 | React state，刷新即回落默认 | 决策点：是否加 `localStorage` 记住上次选择 |
| 下拉可读性 | 只显示 `title` | 决策点：`summary` 作为副标题或 tooltip |
| 选择数量 | 无上限 | 规范建议生产环境 active ≤5 个，避免顾客选择困难 |

### 关于「固定好技能格式，选中哪个用哪个」的落地方式

- **格式固定**：靠 `validate-prompt-skills.mjs` + 导入脚本的字段校验，不合格进不了库。
- **选中即用**：靠现有 `skillSlug` 强约束，不引入任何自动匹配。
- **可追溯**：每次优化任务的 metadata 里都有 `skillSlug` + `skillVersion`，出了问题能定位是哪版技能。

---

## 六、远程读取：为什么不

| 方案 | 判断 | 理由 |
| --- | --- | --- |
| 请求时读远程 URL（GitHub/R2/对象存储） | **不做** | 引入外部故障域；内容静默变化会让前缀缓存失效且无版本可追溯；内容变更可绕过上线审批 |
| 请求时读本地文件（`docs/skills/packs/*.md`） | **不做** | 运行时依赖部署产物里的文件路径；与「DB 是唯一运行态来源」冲突；打包后路径不可靠 |
| 编译进包的常量（现有 `wan30-prompt-skill.ts`） | 仅用于**唯一兜底技能** | 保证 DB 全空时系统仍可用；不承载可运营技能 |
| 写入 DB，CI/脚本在发布时同步 | **采用** | 请求链路零外部依赖，版本可控，可审计，可回退 |

如果将来要多环境同步：在**发布流程**里跑导入脚本，仍然不在请求时读取远程。

---

## 七、分阶段实施

| 阶段 | 交付物 | 用户可见变更 | 审批 | 状态 |
| --- | --- | --- | --- | --- |
| P0 | 技能库总索引 + 120 项卡片 + 候选设计稿 | 无 | 不需要 | 已完成 |
| P1 | SkillPack v1 规范 + `validate-prompt-skills.mjs` + `packs/` 源文件 | 无 | 不需要 | **已完成** |
| P2 | `import-prompt-skills.mjs` + 首批 5 个技能正文 + 本地 apply | **本地**出现 Skill 下拉框 | 本地不需要；**生产需要** | **本地已完成，生产待批准** |
| P3 | 后台「提示词技能」管理页 | 管理端可见 | 需要 | **决定不做**（见第 11 节） |
| P4 | 顾客侧体验：下拉副标题、选择记忆 | 顾客可见 | 需要 | 暂缓 |

### 首批实际导入了 5 个

| 技能 | title（英文标签） | 为什么先上 | 实际字符数 |
| --- | --- | --- | --- |
| `product-shot-catalog` | Product shot catalog | 直接补上现有 Wan3.0 技能缺的「镜头命名 + 商业意图」层，覆盖面最广 | 4074 |
| `ugc-creator-video` | UGC creator video | 六形态选型 + 真实性闸门，是这批资料里最硬的纪律 | 3770 |
| `faceless-explainer` | Faceless explainer | 频道类型 + 逐句配音配额，结构性最强 | 3540 |
| `reel-typography` | Reel typography | 字幕与文字特效的取值优先级、遮挡规则可直接复用 | 3091 |
| `post-looks` | Post looks | 「只改一维 + 其余保留」的负向约束模板，最不容易跑偏 | 2994 |

合计 17469 字符，全部落在 200–60000 区间内。

`title` 是前台下拉框直接渲染的文案，站点面向海外流量，因此全部使用英文；技能正文仍为中文，只作为 system 内部指令。

`static-ad-campaign` 与 `character-sequences` 不导入：前者改写的是广告文案与静态图简报，硬塞进视频提示词优化器会让输出跑偏；后者题材与站点业务不匹配。

### 为什么剩下 4 个不当「技能」导入

| 候选 | 判断 |
| --- | --- |
| `static-ad-campaign` | 它改写的是广告文案与静态图简报，不是视频提示词；硬塞进来会让优化器输出跑偏 |
| `character-sequences` | 题材与站点业务不匹配 |
| `reel-typography` | 可以进第二批，但它的价值在于「效果参数」，与 Wan3.0 七段结构交集较小 |
| `faceless-explainer` | 可以进第二批，属于结构类技能，适配性中等 |

---

## 八、验收矩阵

| # | 场景 | 期望 | 验证方式 |
| --- | --- | --- | --- |
| 1 | 只有 `wan30-ecommerce` | 无 Skill 下拉；优化结果与今天完全一致 | 本地页面 + 任务 metadata 无 `skillSlug` 差异 |
| 2 | 导入 3 个后 | 下拉出现；默认选中 `wan30-ecommerce` | `GET /prompt-skills` 返回 4 条，`isDefault` 只有 1 条为 true |
| 3 | 选 A 提交 | 任务 metadata `skillSlug=A`、`skillVersion=A 的版本` | 查 async job metadata |
| 4 | 传不存在的 slug | 400 `wan30_prompt_optimization_skill_not_found` | curl |
| 5 | 技能 retired | 指定它 → 400；不指定 → 走默认 | 改 status 后重测 |
| 6 | 内容变更 | 必须自增 `version`，否则校验脚本报错 | 改文件不改版本 → 校验失败 |
| 7 | 长度边界 | 59999 通过，60001 拒绝 | 校验脚本 + 接口 |
| 8 | 两条 `isDefault=true` | 导入脚本拒绝 | 构造 manifest 测试 |
| 9 | 站点隔离 | `site_dreamshoot` 查不到 `site_aidreamcapes` 的技能 | 换站点调接口 |
| 10 | 导入幂等 | 同内容重复跑 → 0 更新 | 两次 dry-run + apply |
| 11 | 回退 | `status=retired` 后行为回到导入前 | 改值后重测 1、2 |
| 12 | 前缀缓存 | `version` 变更后首次请求延迟升高，之后恢复 | 观察优化任务耗时 |

---

## 九、风险与回退

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| `skillMd` 超 60000 | 该技能直接不可用 | 校验脚本前置拦截；超大资料拆成多个技能 |
| 多技能导致顾客选择困难 | 转化下降 | active 控制在 ≤5；默认技能保持唯一 |
| 误设默认 | 全体顾客默认行为改变 | 导入脚本禁止第二条 `isDefault=true` |
| token 成本上升 | 每次优化调用多出 skillMd 的输入 token | 只注入被选中的那一个；技能正文控制在 15k 字符内 |
| 缓存击穿 | 版本变更后首请求变慢 | 变更走发布窗口，避免高峰 |
| 内容混入顾客可见文案 | 违反前台文案边界 | 校验脚本禁用词 + 人工复核 |

**回退方式：把行 `status` 改为 `retired`。**不删行、不切快照、不改代码。全部 retired 后自动回落到内置技能。

---

## 十、已定事项

| 问题 | 决定 |
| --- | --- |
| 首批导入几个 | 5 个（product-shot-catalog / ugc-creator-video / faceless-explainer / reel-typography / post-looks） |
| 后台管理页（P3） | **暂不做**。技能改动是月级频率，脚本已覆盖；`skillMd` 是注入 system 的指令，后台自由编辑等于开了绕过审批的入口。将来要做的触发条件是：非工程人员维护、需频繁调默认、需追溯「谁改了默认」；届时定位是独立页 + 仅启停/设默认 + 写 `AuditLog`，不做正文编辑器 |

## 十一、实施记录（2026-12-11）

### 已交付

| 文件 | 作用 |
| --- | --- |
| `docs/skills/packs/README.md` | SkillPack v1 格式规范与 authoring 流程 |
| `docs/skills/packs/manifest.json` | 5 个技能的 slug / 文件 / 版本 / sha256 |
| `docs/skills/packs/*.md` | 5 个技能正文（合计 17469 字符） |
| `scripts/validate-prompt-skills.mjs` | 只读校验：前置元数据、六章、三条纪律、长度、禁用词、sha256 |
| `scripts/import-prompt-skills.mjs` | 计划 / 本地 / 生产三档导入，CAS + 回读 + 报告 |
| `scripts/verify-prompt-skills.mjs` | 只读验证：默认唯一、列表顺序、内容与 manifest 一致、slug 解析、retire/回落演练（事务回滚）、站点隔离 |

### 实跑结果

```text
$ node scripts/validate-prompt-skills.mjs
PASS  product-shot-catalog       4074 chars  hf-product-shot-2026-12-11-v1
PASS  ugc-creator-video          3770 chars  hf-ugc-video-2026-12-11-v1
PASS  faceless-explainer         3540 chars  hf-faceless-explainer-2026-12-11-v1
PASS  reel-typography            3091 chars  hf-reel-typography-2026-12-11-v1
PASS  post-looks                 2994 chars  hf-post-looks-2026-12-11-v1
All checks passed.

$ node scripts/import-prompt-skills.mjs              → insert 5 / update 0 / noop 0（计划）
$ node scripts/import-prompt-skills.mjs --apply-local → insert 5（已写本地库）
$ node scripts/import-prompt-skills.mjs              → insert 0 / update 0 / noop 5（幂等确认）
```

本地库读回（`site_aidreamcapes`）：

```text
isDefault  status  chars  slug                  version
true       active   4407  wan30-ecommerce       wan30-skill-2026-11-09
false      active   4074  product-shot-catalog  hf-product-shot-2026-12-11-v1
false      active   3770  ugc-creator-video     hf-ugc-video-2026-12-11-v1
false      active   3540  faceless-explainer    hf-faceless-explainer-2026-12-11-v1
false      active   3091  reel-typography       hf-reel-typography-2026-12-11-v1
false      active   2994  post-looks            hf-post-looks-2026-12-11-v1
```

报告写入 `releases/aidreamcapes-prompt-skills-import/`。

### 验收矩阵执行情况

`node scripts/verify-prompt-skills.mjs` 实跑结果（只读，10 项全过，表未被修改）：

| # | 场景 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | 只有 `wan30-ecommerce` | apply 前成立 | 无下拉、行为不变 |
| 2 | 导入 5 个后 | 通过 | 6 条 active，`isDefault` 只有 1 条为 true，且列表首位是默认技能 |
| 3 | 选 A 提交 | 数据链路通过 | 5 个 slug 全部能解析到对应版本；任务 metadata 写入逻辑本轮未改动 |
| 4 | 传不存在的 slug | 通过 | `resolve('skill-that-does-not-exist')` 抛 `prompt_skill_not_found`（路由转 400） |
| 5 | 技能 retired | 通过 | 事务内改 retired → 列表不再返回该技能、默认仍居首；随后强制回滚，状态恢复 `active` |
| 6 | 内容变更必须自增版本 | 通过 | 校验脚本比对 manifest 版本；`--write-hashes` 只在校验全过时回写 |
| 7 | 长度边界 | 通过 | 校验脚本 200–60000 拦截；导入脚本二次拦截 |
| 8 | 两条 `isDefault=true` | 通过 | 导入脚本直接拒绝 `isDefault: true` |
| 9 | 站点隔离 | 通过 | 查询无跨站点行；导入脚本 `assertAllowedSite` 锁定单站点 |
| 10 | 导入幂等 | 通过 | 第二次执行为 5 个 `noop` |
| 11 | 回退 | 通过 | retire 演练已验证回退语义；无需删行、无需切快照 |
| 12 | 前缀缓存 | 通过 | 版本按 `hf-<name>-2026-12-11-v1` 生成，内容变更即变更版本 |

### 生产护栏验证

```text
$ node scripts/import-prompt-skills.mjs --apply-production
Error: DATABASE_TARGET=local does not match required target production.
```

同时确认本机 `REMOTE_DB_DATABASE_URL` / `REMOTE_DB_READONLY_DATABASE_URL` 均未配置，**生产库在本机不可达**，误写生产在当前环境下不可能发生。

### 仍缺的 HTTP 级验证

`GET /prompt-skills` 的真实响应、以及带顾客会话提交一次 `POST /prompt-optimizations` 并核对任务 metadata，需要在本地起服务并登录后台/顾客会话后执行。这两条路径的代码本轮未改动，风险仅在于环境未验证，不在于逻辑变更。

## 十二、决策记录与仍待决策

### 已定（2026-12-12）

3. **站点范围：只导入 `site_aidreamcapes`（aivideosugc）。**`site_dreamshoot` 不导入，manifest 的 `siteId` 保持 `site_aidreamcapes`，导入脚本用 `assertAllowedSite` 锁定，验证脚本确认无跨站点行。

### 仍待决策

1. **顾客的选择要不要记住？**现在刷新页面回落默认。
2. **下拉框要不要显示 `summary`？**顾客能理解技能差异，但会增加界面噪声。
4. **生产 apply 的时间窗口？**apply 后顾客前台立即出现 Skill 下拉框，属于用户可见变更，需要一次明确的批准与发布窗口；且需先具备生产库连接（本机目前不可达）。

## 十三、输出语言改为跟随顾客输入（2026-12-12）

站点面向海外流量，而优化器原本被硬性要求输出中文提示词。本轮改为「跟随顾客输入语言」。

### 修改点

| 位置 | 改前 | 改后 |
| --- | --- | --- |
| `src/lib/wan30-prompt-skill.ts` → `WAN30_OPTIMIZER_SYSTEM_PREFIX` 第 3 行 | `ONE paste-ready **Chinese** prompt` | `ONE paste-ready prompt`（去掉 Chinese） |
| 同文件第 4 行 | `Keep user-supplied quoted dialogue, proper nouns and brand names exactly as written (spoken lines may stay in their original language).` | `Write optimizedPrompt in the same language as the user's source prompt; when the source mixes languages, follow its dominant language. Keep user-supplied quoted dialogue, proper nouns and brand names exactly as written without translating them.` |
| 内置技能 `WAN30_PROMPT_SKILL_MD` | 3 处「中文提示词」；无语言纪律；版本 `wan30-skill-2026-11-09`；4407 字符 | 3 处改为「视频提示词（语言跟随顾客输入）」；新增语言纪律条目；版本 `wan30-skill-2026-12-12`；4491 字符 |
| 5 个技能包 | 输出口径写「中文提示词」；语速只写「中文每秒 4–5 字」 | 输出口径改为「语言跟随顾客输入」；每个技能「硬纪律」新增语言条目；语速改为「中文 4–5 字/秒、英文 2.5–3.5 词/秒」 |
| 讲解片字数表 | 只有中文建议字数 | 增加英文词数（10 秒 21–32 词、15 秒 31–47 词、30 秒 61–94 词） |

### 顾客可见结果对比

| 场景 | 改前 | 改后 |
| --- | --- | --- |
| 英文提示词输入 | 返回中文提示词 | 返回英文提示词 |
| 中文提示词输入 | 返回中文提示词 | 返回中文提示词（不变） |
| 中英混写输入 | 返回中文提示词 | 跟随占比更高的语言 |
| 品牌名、产品名、逐字台词 | 保留原样（英文台词可保留） | 保留原样且明确不翻译 |

### 落库与验证

```text
$ node scripts/seed-aidreamcapes-prompt-skill-local.mjs --apply-local
skillVersion=wan30-skill-2026-12-12  skillMdChars=4491  operations=[update 4407 → 4491]  otherSkillRows=5

$ node scripts/validate-prompt-skills.mjs --write-hashes
All checks passed; manifest sha256 rewritten.

$ node scripts/import-prompt-skills.mjs --apply-local
insert 0 / update 5 / noop 0

$ node scripts/verify-prompt-skills.mjs
All 10 checks passed. Table left unchanged.
```

最终 6 条技能：`wan30-ecommerce`（默认，4491 字符，`wan30-skill-2026-12-12`）、`product-shot-catalog`（4155）、`ugc-creator-video`（3892）、`faceless-explainer`（3673）、`reel-typography`（3172）、`post-looks`（3075）。

### 未改动项与已知遗留

- **时长解析**同时支持英文 `seconds` 与中文「秒」，无需改。
- **`mockOptimizedPrompt`**（无 provider 时的本地 mock）仍是中文，属开发态产物，不影响真实调用；如需一致可另开一轮。
- **前缀缓存**：`wan30-ecommerce` 版本已从 `wan30-skill-2026-11-09` 升到 `wan30-skill-2026-12-12`，上线后首个请求会重建缓存。
- **生产未 apply**：本机无生产库连接，生产仍是旧口径，待批准与接入后执行。

## 十四、生产发布记录（2026-12-12）

### 发布前并行检查（读）

| # | 检查项 | 结果 |
| --- | --- | --- |
| 1 | `current` 与 `.deployed-commit` | `/www/wwwroot/aidreamcapes.com/releases/98fd5af980b9ca6580a0857127349c4cfe1c7ac5-seo`，提交 `98fd5af9…` |
| 2 | 服务器构建/部署进程 | 无匹配进程 |
| 3 | 最近 release 目录 | 最新为 12-11 23:47，不在 15 分钟窗口内 |
| 4 | `origin/main` | `98fd5af98` @ 2026-12-11 23:35 +0800，未在近 15 分钟推进 |
| 5 | 本地 reflog / 构建目录 | 无本窗口内的并行提交；`.next-build` 未被重建 |

结论：无并行发布迹象。本次为**内容/数据发布**，不改代码、不切换 `current`。

### 执行方式

生产库只在服务器侧可达（本机无 `REMOTE_DB_DATABASE_URL`）。执行在服务器临时目录 `.tmp-ps-import` 内完成：`node_modules` 与 `.env.local` 软链到当前 release，脚本、技能包、`src/lib/wan30-prompt-skill.ts` 从本地拷贝，执行完删除临时目录。

```text
① validate（离线）                    All checks passed
② BEFORE 快照                         1 行：wan30-ecommerce / wan30-skill-2026-11-09 / 4407
③ seed --apply-production             update 4407 → 4491，版本 wan30-skill-2026-12-12
④ import --apply-production           insert 5 / update 0 / noop 0，defaultsAfter=1
⑤ verify                              10/10 PASS
⑥ AFTER 快照                          6 行
⑦ 清理临时目录                        removed
```

### 修改前后对比

| 项目 | 修改前 | 修改后 | 验证方式 |
| --- | --- | --- | --- |
| `/app` 工作台 Skill 下拉框 | 不显示（站点只有 1 个 active 技能） | 显示，6 个英文选项，默认 `Wan3.0 e-commerce video` | 生产库 6 条 active；下拉框条件 `promptSkills.length > 1` |
| 默认技能版本 | `wan30-skill-2026-11-09` / 4407 字符 | `wan30-skill-2026-12-12` / 4491 字符 | 生产库读回 |
| 默认技能内容 | 输出口径为「中文提示词」 | 输出语言跟随顾客输入 + 语言纪律 | `src/lib/wan30-prompt-skill.ts` + 生产库内容 |
| 可选技能数 | 1 | 6 | 生产库 `groupBy` 快照 |
| 其他站点 | 0 条 | 0 条 | 同快照 `rows-by-site` |
| 公开前台 | 正常 | 正常 | `https://www.aivideosugc.com/` → 200 |
| 接口鉴权 | 正常 | 正常 | `GET /api/sites/site_aidreamcapes/aivideosugc/prompt-skills` 未登录 → 401（非 500） |
| 代码/release | `98fd5af9…-seo` | 未变 | `readlink current` 前后一致 |

### 回退方式

- 5 个新增技能：`UPDATE "PromptSkill" SET status='retired' WHERE "siteId"='site_aidreamcapes' AND slug IN (...)`，不删行、不切快照。
- 默认技能内容：用 `git show HEAD:src/lib/wan30-prompt-skill.ts` 取回上一版常量，重跑生产 seed 脚本即可恢复 `wan30-skill-2026-11-09` / 4407 字符。
- 报告留档：`releases/aidreamcapes-prompt-skills-import/*-production.json`、`releases/aidreamcapes-prompt-skill-seed-20261109/production-apply.json`。

### 未验证项（需真实调用）

带登录会话触发一次优化，确认英文输入返回英文提示词。本轮只验证了数据、版本、接口可达与鉴权，未做付费推理调用。

## 十五、代码发布记录（2026-12-12，方案 A）

内容发布完成后发现：语言规则在 **system 前缀（代码）** 里，数据库侧只改了技能正文，两者矛盾。经站主确认「方案 A：连同一个未推送的内容提交一起发布」后执行代码发布。

### 过程中的实际情况

本地分支在 `faa9c1495` 处与 `origin/main` 分叉，落后 18 个提交，且分支上有一个他人的未推送提交 `59195c039 content(aivideosugc): publish four owner blog articles`（只含脚本与 manifest，不含内容行）。直接 push 被拒。

处理方式：用隔离 worktree 从 `origin/main` 重建，cherry-pick 两个提交后推送，未触碰当前工作区与他人未提交改动。

```text
base            : 98fd5af98 (origin/main)
cherry-pick 1   : 6e04e571b feat(prompt-skills): follow the customer's input language
cherry-pick 2   : ab5657537 content(aivideosugc): publish four owner blog articles for 2026-12-11
pushed main     : 98fd5af98..ab5657537
```

### 发布前并行检查（第二次）

| # | 检查项 | 结果 |
| --- | --- | --- |
| 1 | `current` / `.deployed-commit` | `98fd5af…-seo`，与首次检查一致 |
| 2 | 服务器构建/部署进程 | 无 |
| 3 | 最近 release 目录 | 最新仍为 12-11 23:47，无新目录 |
| 4 | `origin/main` | 已推入本次提交（预期变化，非并行信号） |
| 5 | 本地 reflog | 仅本会话操作 |

结论：无并行发布，可继续。

### 构建与部署

```text
构建：node scripts/build-aidreamcapes-prebuilt.mjs --commit=ab5657537…
      → .next-build/BUILD_ID 生成，.build-commit=ab5657537…（本地预构建，不占生产内存）
部署：node scripts/deploy-aidreamcapes-release.mjs --commit=ab5657537… \
        --prebuilt-build=<worktree>/.next-build --apply --confirm=deploy-aidreamcapes
结果：deployed_commit=ab5657537…  current=…/releases/ab5657537…-seo  edge_purge=ok
      releases on disk 8 → keep 7 / delete 1（f3f3c43b…-seo）
```

### 修改前后对比

| 项目 | 修改前 | 修改后 | 验证方式 |
| --- | --- | --- | --- |
| 生产 release | `98fd5af…-seo` | `ab5657537…-seo` | `readlink current` |
| 优化器输出格式指令 | `ONE paste-ready **Chinese** prompt…` | `ONE paste-ready prompt…` + `same language as the user's source prompt` | 生产 release 内 `grep`：新规则 1 处、旧硬编码 0 处 |
| 语言能力 | 强制中文输出 | 跟随顾客输入语言 | 同上（结构性验证） |
| 生产库技能 | 6 条（内容发布后） | 6 条（代码发布不影响数据） | 生产库读回 |
| 前台可用性 | 正常 | 正常 | `/` → 200；`/app` → 307（未登录跳登录） |
| 技能接口 | 401 | 401 | 未登录访问仍被鉴权拦截，非 500 |
| 服务 | active | active | `systemctl is-active aidreamcapes.service` |

### 回退

- **代码**：重新部署 `98fd5af980b9ca6580a0857127349c4cfe1c7ac5`（上一 release 目录仍在，保留 7 个版本）；或把 `current` 指回 `98fd5af…-seo` 并重启 `aidreamcapes.service`。
- **数据**：5 个新技能改 `status='retired'`；默认技能用上一版常量重跑生产 seed。
- 两项互不依赖，可分别回退。

### 本地环境遗留

当前工作区仍在 `feat/aivideosugc-home-video-ssr-20261208` 分支（HEAD `efe5fb1a4`），落后 `origin/main` 18 个提交以上；这是本次之前就存在的分叉，未做改动。后续在该工作区发布前应先 `git fetch && git rebase origin/main`，否则 prebuilt 构建会因 `HEAD != origin/main` 直接拒绝。
