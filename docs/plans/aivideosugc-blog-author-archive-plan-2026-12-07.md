# AIVideosUGC 博客列表改版：最新 50 条 + 作者归档 —— 设计与实施计划（2026-12-07）

状态：**待站主批准（未实施、未改动任何代码或数据）**
适用站点：`https://www.aivideosugc.com`（`site_aidreamcapes`）
关联规范：`AGENTS.md`、`docs/standards/site-data-seo-single-publication-contract.md`、
`~/.agents/skills/site-change-approval-gate/SKILL.md`

---

## 1. 需求转译

| 需求原文 | 转译为可验收的工程目标 |
|---|---|
| /blog 只展示最新 50 条 | `/blog` 的文章网格按发布时间倒序，最多 50 条；更早的文章不进首页网格，但仍可达、可收录 |
| 按作者归档 | 每个作者一个独立归档页，列出该作者**全部**文章（不受 50 条限制） |
| 分类目录页要有对应 URL | 归档页用稳定、可收录的路径 `/blog/author/<author-slug>`，不做 `?author=` 查询参数 |
| /blog 展示所有作者入口 | `/blog` 上有一个服务端渲染的作者目录，链接到每个归档页 |

---

## 2. 现状核查（部署版实测，2026-12-07）

这些事实决定了方案，不是假设：

1. **`/blog` 目前是"预生成卡片数组"**：页面 LivePage 的 `contentJson.sections.v2_main.settings.data.articles`
   里存了 53 张卡片（`href/title/summary/minutes/image/kind`），由每个内容脚本手工追加。
   实测 HTML 里 `<a class="art">` 正好 53 个，**顺序是入库顺序，不是发布时间**，也没有分页/加载更多。
2. **文章已有作者模型**（仅在 `origin/main` 的代码里，本地工作树落后）：
   `blog-document.tsx` 的 `DocumentData.author = { name, role, bio, photo, profileHref, ... }`，
   渲染为 `Author: <a href="/about-us#team">Lewis Jones</a>` + `Published: <time dateTime="…">`。
   另有 `blog-engineering` 变体用 `bep-who` 输出 `Jim Doepker / CTO`。
3. **53 篇的真实作者分布**（逐页抓取生产 HTML）：

   | 作者 | 篇数 | 有 publishedAt |
   |---|---|---|
   | AIVideosUGC（20 篇 industry byline + 5 篇 tutorial meta-line） | 25 | 否 |
   | Lewis Jones | 4 | 是 |
   | Sophia | 5 | 是 |
   | Michael Maynard | 4 | 是 |
   | LaMarcus Chatman | 4 | 是 |
   | Naruebet Nakphong | 4 | 是 |
   | Jim Doepker（含 1 篇 CTO 工程笔记） | 4 | 部分 |
   | BLYDEYUS INC（press release + knowledge base） | 2 | 否 |
   | 无署名（`from-product-link-to-finished-ad-in-minutes` 落地页） | 1 | 否 |

   → 24 篇有 `datePublished`，29 篇没有。
4. **作者头像/角色/简介已有权威来源**：`/about-us` 的 `team.groups`（leadership + specialists），
   `scripts/apply-aivideosugc-blog-authors-2026-11-29.mjs` 已用同一份数据给文章分配作者。
5. **代码基线**：当前工作树 `HEAD=f0428d64a`（2026-12-02），`origin/main=c1ff184fb` 已领先（含作者 byline、
   日期、prev/next 等 139 个文件差异）；工作树还有未提交改动（`aidreamcapes-v2/page.tsx` 等）。
   **实施必须从 `origin/main` 拉新分支**，不能在此工作树上继续叠。
6. **已有的"派生列表"先例**：`src/components/storefront/aidreamcapes-v2/latest-articles.ts`
   已从 `LivePage`（`/blog/*`，`layout: "article"`）在渲染期派生页脚"最新文章"，
   按 `updatedAt` 排序，明确声明"不读 ThemePage / 快照 / 硬编码"。
   本方案沿用同一投影模式，不新增第二套数据源。

---

## 3. 设计

### 3.1 信息架构与 URL

```
/blog                      最新 50 篇（倒序）+ 作者目录 + 原有 intro / steps / FAQ
/blog/author               不做（避免与文章 slug 冲突，也避免多一层空页面）
/blog/author/lewis-jones   作者归档：该作者全部文章
/blog/author/sophia
/blog/author/michael-maynard
/blog/author/lamarcus-chatman
/blog/author/naruebet-nakphong
/blog/author/jim-doepker
/blog/author/aivideosugc       机构作者（25 篇指导类）
/blog/author/blydeyus-inc      公司作者（press / knowledge base）
/blog/<post-slug>              不变
```

- `author` 作为 `/blog` 下的保留一级段：投影时排除 `/blog/author/…` 被当成文章；
  内容脚本新增文章时若 slug 以 `author` 开头直接拒写（防未来冲突）。
- slug 规则：`name` → 小写、非字母数字转 `-`；单名（Sophia）→ `sophia`；
  机构名 `AIVideosUGC` / `BLYDEYUS INC` 使用固定 slug（`aivideosugc` / `blydeyus-inc`），
  由作者归档页自身保存 `authorSlug + aliases`，改名不改 URL。

### 3.2 数据与归属

**唯一内容源仍是 `LivePage.contentJson`，不引入新表、不引入客户端请求。**

1. **作者归档页 = 真实 `LivePage` 行**
   - `pageType: "blog-author"`，`slug: "/blog/author/<slug>"`，`templateKey: "blog-author"`。
   - `sections.v2_main` = `aidreamcapes_v2_page` + `layout: "index"`，`data` 含：
     `id: "blog-author"`、`authorSlug`、`authorName`、`authorRole`、`authorPhoto`、`authorBio`、
     `authorAliases: ["Lewis Jones"]`、`h1`、`lead`、`articlesHeading`、`breadcrumbs`、`articles: []`（渲染期注入）。
   - `seo` 自带 `title / description / canonical / canonicalPath / robots / jsonLd`（CollectionPage + BreadcrumbList + Person）。
   - 这样 `/blog/author/x` 直接走现有链路：`findPage` → published route → `metadataForPublishedStorefrontPage`
     → v2 shell → `isAidreamcapesComPublicRedesignPath`，**路由层不需要改**；sitemap 也会自动收录
     （`sitemapEntriesForSite` 遍历所有可渲染且可收录的 LivePage）。
   - 作者页是"数据驱动的归档"，列表在渲染期从文章 LivePage 投影，因此新增文章不用回头改作者页。

2. **文章上的作者归属**
   - 已有 `data.author.name` 的 25 篇：直接使用（头像/角色/简介来自 About Us）。
   - `blog-document` 的 `data.byline`（字符串，如 `AIVideosUGC · Industry Guide`）：取 `·` 前段。
   - `blog-engineering` 的 `data.byline`（对象 `{name, role, note}`）：取 `name`。
   - tutorial 变体的 `meta-line`（`7 min read · AIVIDEOSUGC`）：取 `·` 后段，规范化 `AIVIDEOSUGC` → `AIVideosUGC`。
   - 落地页无署名：归入 `AIVideosUGC`（机构作者），不虚构个人。
   - 匹配顺序：`post.data.author.name` → byline/metadata 归一名 → 站点品牌；
     再按作者页的 `authorAliases`（大小写/空格归一）映射到 `authorSlug`。
     无法映射的署名：归入机构作者并在 smoke 里报警（不静默丢失）。

3. **发布时间**
   - 有 `data.publishedAt`（24 篇）用它；没有的用 `LivePage.createdAt`（数据库真实行时间，不虚构日期）。
   - 排序键：`publishedAt ?? createdAt`，同值按 slug 兜底，保证稳定。
   - 卡片展示：只有存在 `publishedAt` 时才显示日期（避免把"入库时间"写成"发布于"）；
     若后续批准"给 29 篇补 publishedAt"的字段级内容任务，再统一显示。

### 3.3 `/blog` 渲染

- 成员与顺序：**渲染期派生**（不读预生成数组作为成员来源）。
  投影函数遍历站点 `/blog/*` 的文章 LivePage → 过滤重定向源/作者页 → 去重 → 按 §3.2 排序 → 取前
  `articlesLimit`（默认 50，存在 hub 的 `data.articlesLimit`，可编辑）。
  预生成数组仅作为**展示覆盖**（按 `href` 合并标题/摘要/封面/阅读时长），既保住了现在精修过的卡片文案，
  也不会因为漏更新而漏文章。数组里已删除文章的卡片会被自动忽略。
- 卡片新增两行元信息：`作者名`（链接到该作者归档）+ `发布日期`（有则显示）。当前只有"X min read"。
- **作者目录**（新组件，服务端渲染）：位于 "All Articles" 标题之前，横向卡片/胶囊：
  头像（机构作者用 logo/首字母）+ 姓名 + 角色 + `N articles`，整卡为 `<a href="/blog/author/<slug>">`；
  手机端两列/单列换行，无 JS 也能点。
  文案（标题/说明）来自 hub `contentJson` 的 `data.authorDirectory: { title, lead }`，
  由字段级内容脚本写入，不在代码里硬编码营销文案。
- `/blog` 保留现有 intro / steps / FAQ / CTA，不改这些区块。
- 计数：`{articleCount}/{tutorialCount}` 文案占位符改为按派生结果填充（53 / N），不再依赖预生成数组长度。

### 3.4 作者归档页渲染

- 结构：面包屑（Home / Blog / Author）→ 作者 hero（头像、姓名、角色、简介、`N articles`）→ 该作者全部文章
  （复用 `/blog` 的 `.articles/.art` 卡片样式，保持一致）→ "Other authors" 横排入口 → 回到 `/blog`。
- 上限：不设 50 条上限（需求要求"全部文章"）；某作者文章过多时后续可加 `/blog/author/x/page/2`，本期不做。
- 空归档：作者 0 篇 → 不进入 `/blog` 目录；页面 `seo.robots.index=false`，正文给一句
  "No articles yet"，不产生空白的可收录页（同步脚本负责切换）。
- 未知 slug：`/blog/author/不存在的名字` → 404（不重定向到 /blog，避免软 404）。

### 3.5 SEO / 结构化数据 / 内链

| 项目 | 方案 |
|---|---|
| 标题 | `Articles by Lewis Jones | AIVideosUGC`（存于作者页 `seo.title`） |
| 描述 | 角色 + 简介摘要（存于 `seo.description`），不拼接内部信息 |
| canonical | 自指 `https://www.aivideosugc.com/blog/author/<slug>` |
| robots | `index, follow`（推荐；若某作者 <3 篇可改 `noindex,follow`，见待确认项） |
| JSON-LD | `CollectionPage` + `BreadcrumbList` + `Person`（`@id` 指向 `/about-us#team` 同一实体）；文章页已有的 `BlogPosting.author` 保持不变 |
| sitemap | 自动新增 8 条作者页 URL；文章 53 条不变；不产生重复 loc |
| 内链 | `/blog` → 作者目录 → 作者页 → 文章；文章 byline → 该作者页；作者页 → 其他作者 |
| 重复内容 | 作者页只给标题+摘要+封面，不发全文；文章 canonical 不变 |
| 旧链接安全 | 不删除、不改名任何现有 `/blog/<slug>`；作者页是新增路径，不触发 308/404 窗口 |

### 3.6 SSR / 性能 / 无障碍

- 全部服务端渲染，无 `"use client"`、无 fetch/XHR；不新增 RSC 预热。
- 投影是对已加载 `site.pages` 的内存遍历（53 篇量级），无额外数据库往返。
- 卡片是 `<a>`，作者头像 `alt` 用姓名；目录有 `aria-label`；焦点样式沿用 `.adc2 :focus-visible`。
- 作者页与 `/blog` 都保持现有 Ink/Paper 主题变量，不新增独立配色。

---

## 4. 实施分解（建议 3 个 PR）

### P0 准备（不发布）
1. 从 `origin/main` 建分支（如 `feat/blog-author-archive-20261207`）；把工作树里与本任务无关的
   `aidreamcapes-v2/page.tsx` 未提交改动先归档/另开分支，避免混入。
2. 确认站点 = `site_aidreamcapes`（`www.aivideosugc.com`）。

### P1 代码（纯新增 + 小改，未上线前不影响生产）
| 文件 | 改动 |
|---|---|
| `src/components/storefront/aidreamcapes-v2/blog-index.ts`（新） | 纯函数投影：`blogPostsForPages()`、`blogAuthorsForPages()`、`authorSlugFor()`、`normalizeAuthorName()`；兼容 v2 / blog-document / engineering / tutorial / landing 五种数据形态；排除 `/blog/author/*` 与重定向源；`BLOG_HUB_LATEST_LIMIT = 50` |
| `src/components/storefront/aidreamcapes-v2/author-directory.tsx`（新） | 服务端作者目录（头像/首字母、姓名、角色、数量、链接），复用 `.adc2` 设计变量 |
| `src/components/storefront/aidreamcapes-v2/page.tsx` | `HubPage`：`data.authors` 存在时渲染目录；卡片显示作者/日期；支持 `articlesHeading`；作者页 `data.authorSlug` 时渲染作者 hero（头像/角色/简介） |
| `src/components/theme-renderer.tsx` | v2 分支内，对 `site_aidreamcapes` 的 `/blog` 注入派生 `articles`（≤50）+ `authors`；对 `/blog/author/*` 注入该作者全部文章 + 其他作者；不改变其他任何站点/路径 |
| `src/components/storefront/aidreamcapes-v2/blog-document.tsx`、`blog-engineering.tsx` | byline 链接从 `/about-us#team` 改为 `/blog/author/<slug>`（仅当作者页存在；否则保留 About Us），作者卡里的 About Us 链接保留 |
| `src/lib/theme/json-ld.ts` | 不需要改：作者页 JSON-LD 存在 `contentJson.seo.jsonLd` |

> 说明：`blog-index.ts` 是纯投影，`LivePage.contentJson` 仍是唯一内容源，符合
> "Public page content must be read only from LivePage.contentJson"；这里派生的是**导航/卡片成员**，
> 与已上线的页脚"最新文章"同一模式，不硬编码文案。

### P2 内容（先本地 dry-run，再按审批目标执行）
| 脚本 | 作用 |
|---|---|
| `scripts/sync-aivideosugc-blog-authors-2026-12-07.mjs`（新） | 从当前文章 LivePage 归集 8 个作者，**幂等创建/更新** `/blog/author/<slug>` LivePage：作者信息、别名、h1/lead/heading、canonical、CollectionPage+Person JSON-LD、`mediaManifest`（头像）；0 篇作者切 `noindex`；输出 manifest；compare-and-set + `site_aidreamcapes` 过滤 |
| `scripts/apply-aivideosugc-blog-hub-author-directory-2026-12-07.mjs`（新） | 字段级写 hub：`data.articlesLimit = 50`、`data.authorDirectory = {title, lead}`（公开文案）；不动 `data.articles` 成员与顺序；输出前后 hash |
| （可选）`scripts/backfill-aivideosugc-blog-published-at-*.mjs` | 把 29 篇缺失的 `publishedAt` 设为该 LivePage 的 `createdAt` 日期，使卡片日期一致；**属于内容变更，需单独批准** |

### P3 验证（本地 + 生产只读）
见 §5。

### P4 发布
1. 审批通过 → 跑发布前并行检查（5 项：服务端 current、构建进程、release 时间戳、origin/main 推进、本地 reflog）。
2. **先代码后内容**：代码上线（作者目录/投影/作者页渲染能力就绪）→ 再执行作者页与 hub 字段内容脚本 → 立即回读。
3. 若顺序颠倒，会出现"作者页 LivePage 存在但代码还不认识"的空页窗口，必须避免。

---

## 5. 验收与回归清单

**功能**
- [ ] `/blog`：`<a class="art">` 恰好 50 个，按 `publishedAt ?? createdAt` 倒序；日期同值时顺序稳定。
- [ ] `/blog`：作者目录 8 个入口，链接分别为 `/blog/author/<slug>`；手机/桌面都可见且可点。
- [ ] 每个作者页：文章数 = 该作者真实总数（6 人 4–5 篇、aivideosugc 26、blydeyus-inc 2）；
      合计覆盖 53 篇；不在首页 50 条内的 3 篇可通过作者页到达。
- [ ] `/blog/author/unknown-slug` → 404；无空归档被收录。
- [ ] 文章 byline 点击进入正确作者页（若批准改链）。

**SSR / 契约**
- [ ] `curl` 原始 HTML 即含 50 张卡片、8 个作者链接、作者页全部卡片；禁用 JS 仍完整。
- [ ] 页面 HTML 中无 `fetch(`、`XHR`、`EventSource`、RSC 预热请求。
- [ ] 无 `"use client"` 新增到公开数据链路。
- [ ] 不改 `/guides`、`/ai-image-generation`、首页、页脚等其他页面的输出（diff 实测）。

**SEO**
- [ ] 每页唯一 `<title>`、`meta description`、自指 canonical（https、www）。
- [ ] 每页恰好 1 个 `<h1>`；作者页 JSON-LD 可被解析（CollectionPage/BreadcrumbList/Person）。
- [ ] `/sitemap.xml` 新增 8 条 author URL、53 条文章 URL 不变、无重复 loc、`lastmod` 合理。
- [ ] 无 5xx/4xx 窗口；现有 53 个文章 URL 200，canonical 未变。
- [ ] robots 未被 `x-robots-tag: noindex` 误伤（本地/预览除外）。

**回归脚本**
- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] 新增 `scripts/smoke-aivideosugc-blog-authors.mjs`（SSR 抓取断言，可对本地/预览/生产只读）
- [ ] 现有 `scripts/smoke-aidreamcapes-seo-contract.mjs`、`smoke-aidreamcapes-seo-browser.mjs` 保持通过

---

## 6. 风险与回滚

| 风险 | 影响 | 缓解 |
|---|---|---|
| 作者归类口径被质疑 | 归档内容不符预期 | 先 dry-run 输出"文章 → 作者"全表给站主确认；别名可改，URL 不变 |
| 29 篇无日期 → "最新 50" 口径 | 排序与直觉不符 | 用 `createdAt` 兜底；可选补 `publishedAt` 字段（单独批准） |
| 派生列表绕过"内容只能来自 contentJson"质疑 | 契约审查 | 成员来自 LivePage 行；文案来自 contentJson；仅卡片展示用存储覆盖；与页脚先例一致 |
| 新增 8 个归档被判定薄内容 | 收录质量 | 每页有唯一标题/简介/作者简介/全部文章列表；必要时对 <3 篇作者 `noindex` |
| 代码/内容发布顺序错 | 作者页空白或 404 | 先代码后内容，同一窗口内回读 |
| 工作树基线落后 | 覆盖生产已有作者功能 | 必须从 `origin/main` 新分支实施，禁止在落后树上直接改 |
| 并行发布 | 500/目录被清 | 发布前 5 项并行检查；隔离构建目录 |

**回滚**
- 代码：revert 对应 commit 后重新发布（单一功能开关式：`theme-renderer` 注入逻辑可按 `BLOG_AUTHOR_ARCHIVE_ENABLED` 常量关闭，恢复旧 53 条顺序）。
- 内容：作者页 LivePage 删除（或 `seo.robots.index=false` + 从目录移除）；hub 字段恢复为脚本记录的前值。
- 回滚后验证：`/blog` 恢复 53 卡（或旧行为）、作者页 404、sitemap 回到原条目数。

---

## 7. 待站主确认（批准后才实施）

| # | 决策 | 推荐值 | 备选 |
|---|---|---|---|
| 1 | 站点范围 | 仅 `www.aivideosugc.com`（`site_aidreamcapes`） | 其他站点另行提案 |
| 2 | 作者目录口径 | 8 个：6 位 About Us 团队作者 + `AIVideosUGC` 机构 + `BLYDEYUS INC` 公司（待最终确认） | 只列 6 位个人作者，机构文章不进归档 |
| 3 | 无署名文章归属 | `AIVideosUGC` 机构作者（不虚构个人） | 新增 "Editorial team" 作者 |
| 4 | 日期口径 | **已确认**：有 `publishedAt` 用发布日；没有则 `createdAt` 仅用于排序、不显示 | 补 29 篇 `publishedAt = createdAt` 并显示 |
| 5 | 作者页收录 | **已确认**：`index,follow` | 全部 `noindex,follow`（先观察再开） |
| 6 | 文章 byline 链接 | **已确认**：只把已存在的 `Author: 姓名` 链接目标从 `/about-us#team` 改为作者归档页；不新增链接、不改文案、不影响文章正文 | 保持 `/about-us#team`，只在 `/blog` 提供目录 |

### 7.1 两个"机构作者"是什么

它们不是新建的实体，而是当前 53 篇文章里**已经存在的 byline 署名**，只是散在文章页上：

| 机构作者 | 来源 byline（现状） | 篇数 | 典型文章 |
|---|---|---|---|
| `AIVideosUGC` | `AIVideosUGC · Industry Guide`（20 篇）；tutorial 的 `meta-line: … · AIVIDEOSUGC`（5 篇） | 25 | `/blog/ai-video-tools-for-ugc-ads-in-the-pet-industry`、`/blog/ai-image-generator-tutorial-product-photos-from-one-shot` |
| `BLYDEYUS INC` | `BLYDEYUS INC · Official Announcement`、`BLYDEYUS INC · Official Reference` | 2 | `/blog/aivideosugc-launches-ai-ugc-video-generator`（新闻稿）、`/blog/aivideosugc-company-knowledge-base`（公司知识库） |

说明：About Us 写明「AIVideosUGC is an online service operated by BLYDEY INC」，所以这两个是品牌主体与运营公司的区别。
归档页会用品牌 logo/首字母 + 现有 About Us 里的公司简介，不虚构个人头像；无署名的落地页归到 `AIVideosUGC`。
| 7 | 卡片元信息 | 新增"作者 + 发布日期" | 只加作者，不加日期 |
| 8 | 50 条边界 | 作者页作为完整索引；本期不做 `/blog/page/2` | 增加分页归档 |

---

## 8. 预期改动规模

- 新增代码文件：2 个（投影 + 作者目录组件）
- 修改代码文件：3 个（v2 `page.tsx`、`theme-renderer.tsx`、2 个 byline 组件）
- 新增脚本：2（必要）+ 1（可选补日期）
- 新增 LivePage：8 行（作者归档）
- 修改 LivePage：1 行（`/blog` 的 `articlesLimit` + 作者目录文案）
- 不改数据库表结构，不改路由，不改现有 53 个文章 URL。

---

## 9. 实施记录（2026-12-08，本地验证，未发布）

工作树：`prawn-blog-authors`，分支 `feat/blog-author-archive-20261208`，基线 `origin/main@c1ff184fb`。

### 9.1 已落地

| 类型 | 文件 | 内容 |
|---|---|---|
| 新增 | `src/components/storefront/aidreamcapes-v2/blog-index.ts` | 文章/作者投影；兼容 `article`、`blog-document`、`blog-engineering`、`blog-landing`；排除重定向源与作者页；按 `publishedAt ?? createdAt ?? updatedAt` 倒序（最后编辑时间不能压过更新的发布日）；默认 50 条上限，支持 `data.articlesLimit` |
| 新增 | `src/components/storefront/aidreamcapes-v2/blog-authors.tsx` | 服务端作者目录 + 作者归档 hero + 独立 CSS（`.adc2` 作用域） |
| 修改 | `.../aidreamcapes-v2/page.tsx` | 作者目录渲染、作者 hero、卡片作者/日期、`articlesHeading`；无封面时不留空图位 |
| 修改 | `src/components/theme-renderer.tsx` | 仅 `site_aidreamcapes`：`/blog` 注入派生列表与作者目录；`/blog/author/*` 注入该作者全部文章；`blog-document` 的已有作者链接改指归档（无归档时保持原链接） |
| 修改 | `.../aidreamcapes-v2/parts.tsx` | `Faq` 对缺省数组防御（作者页无 FAQ） |
| 新增 | `scripts/sync-aivideosugc-blog-authors-2026-12-08.mjs` | 幂等创建/更新作者归档 LivePage + 写 hub 的 `articlesLimit`/`authorDirectory`；CAS、manifest、站点隔离；默认 dry-run |
| 新增 | `scripts/lib/aivideosugc-blog-authors-2026-12-08.mjs` | 作者名册（6 位团队作者 + 2 个机构）、别名匹配、目录文案 |
| 新增 | `scripts/smoke-aivideosugc-blog-authors.mjs` | 只读 SSR 冒烟：上限、作者目录、每页文章数、h1、canonical、robots、Person/CollectionPage JSON-LD、未知作者 404 |

本地数据库（`DATABASE_TARGET=local`）已应用：新增 2 个作者页（本地仅有 6 篇现行文章），`/blog` 写入 `articlesLimit=50` 与作者目录文案。**未触碰生产数据库。**

### 9.2 修改前后对比（本地 `127.0.0.1:3012/site/aidreamcapes`）

| 项目 | 修改前 | 修改后 | 验证方式 |
|---|---|---|---|
| `/blog` 作者目录 | 无 | 2 个入口（本地数据），链接 `/blog/author/<slug>` | 原始 HTML 含 `data-blog-author-directory`；作者链接 2 个 |
| `/blog` 文章成员来源 | 页面内预生成数组（入库顺序） | 由 `/blog/*` LivePage 投影，按日期倒序（缺失日期用行更新时间） | `articlesLimit=3` 临时验证：卡片数 3；恢复 50 后 6 |
| 卡片元信息 | `X min read` | `X min read · 发布日期（有则显示）` + `By 作者` | HTML 片段含 `art-meta` 与 `art-author` |
| 作者归档页 | 不存在（404） | `/blog/author/aivideosugc` 4 篇、`/blog/author/blydeyus-inc` 2 篇 | 200；各页 `<h1>`×1；canonical 自指；`robots=index, follow` |
| 作者页结构化数据 | — | `BreadcrumbList` + `Person` + `CollectionPage` + `ItemList` | JSON-LD 解析通过，`numberOfItems` 与卡片数一致 |
| 未知作者 | 404 | 404 | `/blog/author/this-author-does-not-exist` → 404 |
| 文章页 byline | `Author → /about-us#team` | 有归档时 `Author → /blog/author/<slug>`（仅改已存在的链接；无归档不变） | 临时注入 `data.author` 验证：`Author: <a href="/blog/author/aivideosugc">`，随后已还原 |
| 无 JS 访问 | SSR | SSR（未新增客户端数据请求） | 直接 `fetch` 原始 HTML 即含全部卡片与作者链接 |
| 其他站点 | — | 未变 | `site_aidreamcapes` 守卫；`/site/mydreamshoots/blog` 200 且无作者目录 |
| 类型/规范 | — | 通过 | `tsc --noEmit` exit 0；ESLint 新增文件 0 warning |

### 9.3 未受影响的关键约定

- 未删除、未改名任何现有 `/blog/<slug>`；作者页是纯新增路径。
- 文章页正文、标题、图片、canonical 不变；只有已存在的作者链接换目标。
- `/guides`、`/pricing`、首页、`/about-us` 本地 200，输出结构未变。
- 未新增 `"use client"`，未新增 `fetch`/XHR/EventSource 数据请求。
- 仅读取 `LivePage.contentJson`；作者页文案来自作者页自身与 About Us 公开内容。

### 9.4 本地未能验证、需在发布窗口核对的项

1. **生产作者映射与篇数**：本地库只有 6 篇现行文章，生产为 53 篇 / 8 个作者（预期 26 + 5 + 4 + 4 + 4 + 4 + 4 + 2）。需用生产只读凭据跑 dry-run 生成完整映射表后再批准。
2. **sitemap**：本地 sitemap 已存在既有缺项（`/industries/*`、`/ai-actors`、多数博客文章都不在本地 sitemap），与本次改动无关；生产 sitemap 当前含 54 条 `/blog` URL，作者页会在发布后按同一规则进入，需发布后实测。
3. **50 条边界**：本地文章不足 50，仅用临时 `articlesLimit=3` 验证了截断逻辑。
4. **机构命名**：现有 byline 写作 `BLYDEYUS INC`，About Us 写作 `BLYDEY INC`（法律主体）。当前归档显示 `BLYDEYUS INC` 并同时匹配两个别名；是否统一名称待站主确认。

### 9.5 发布步骤（待批准）

1. 生产只读 dry-run：`node scripts/sync-aivideosugc-blog-authors-2026-12-08.mjs --target=remote-readonly`，核对 8 个作者与 53 篇文章的映射、以及 hub 文案 diff。
2. 发布前并行检查（5 项）；代码发布（本分支）。
3. 生产内容应用：`--target=production --apply --confirm=aivideosugc-blog-authors-2026-12-08`（先代码后内容）。
4. 回读：`node scripts/smoke-aivideosugc-blog-authors.mjs --base=https://www.aivideosugc.com --expect-authors=8`；核对 sitemap 新增 8 条作者 URL、53 篇文章 URL 不变。
5. GSC：提交 sitemap、抽查 2 个作者页 URL 检查。

回滚：删除创建的 8 个 `/blog/author/*` LivePage；hub 的 `articlesLimit`/`authorDirectory` 按 manifest 前值恢复；代码 revert 后发布。作者页删除前先确认无外链收录（或先 `seo.robots.index=false`）。

---

## 10. URL 与收录核查（2026-12-08，本地 host 模式）

### 10.1 URL 正确性

| 检查 | 结果 |
|---|---|
| `/blog`、2 个作者页、6 篇文章、文章内链（共 9 个 `/blog*` 页面） | 全部 200 |
| 作者目录链接 | 根相对 `/blog/author/<slug>`；host 模式无 `/site/` 前缀 |
| canonical | `/blog` → `https://www.aivideosugc.com/blog`；作者页 → `https://www.aivideosugc.com/blog/author/<slug>`；无 `/site/` |
| 未知作者 | 404，`noindex,nofollow` |
| 每页 `<h1>` | 恰好 1 个 |
| 嵌套 `<a>` / 空 `src` / 缺 `alt` | 未发现 |
| 作者卡片点击 | 跳转到对应作者归档，h1 正确 |

### 10.2 收录

| 检查 | 结果 |
|---|---|
| 作者页 `meta robots` | `index, follow, max-image-preview:large` |
| 作者页 `x-robots-tag` | 无 |
| 生产 robots.txt | `Allow: /`，只屏蔽 `/app/`、`/api/`、`/login`、`/site/`；`/blog/author/*` 允许 |
| sitemap（生产 host 模式） | 53 篇文章 + `/blog` + **2 个作者页**（本地数据）；已补显式提交逻辑 |
| sitemap（localhost） | 走的是旧的 ThemePage 平台投影，本地结果不可作为生产依据（旧工作树同样如此） |

本次修复了一个 sitemap 盲点：作者页链接只存在于渲染期输出，不在任何 `contentJson` 里，
sitemap 的 href 收集发现不了。`seo-indexing.ts` 现在对 `site_aidreamcapes` 的
`pageType === "blog-author"` 页面做显式提交，仍要求 route 可渲染且 `sitemapEligible`。

### 10.3 布局与 SSR

| 检查 | 结果 |
|---|---|
| 1280px / 390px | 无横向溢出；作者目录、卡片、hero 正常 |
| 禁用 JS | 6 张卡片 + 2 个作者入口仍在（纯 SSR） |
| 其他站点 | `aidreamcapes-eu`、`aidreamshoots`、`mydreamshoots` 的 `/blog` 200，无作者目录 |
| `/guides`、`/pricing`、首页 | 200，结构未变 |

### 10.4 本地环境噪音（不是本次缺陷）

1. 卡片图片黑块：`/ai-image-generation/*` 资源不在本工作树，本地 404；旧工作树同样 404，生产正常。
2. `Hydration failed` 控制台报错：旧工作树 `/blog` 同样存在，属于 dev-only；生产 `/blog` 无该报错。
3. Next dev 的「1 Issue」角标是开发工具提示，不进入生产。
4. 本地 sitemap 缺 `/industries/*`、`/ai-actors` 等：旧工作树同样缺失，原因是 localhost 走 ThemePage 平台投影。

### 10.5 仍需生产窗口确认

- 8 个作者页的真实篇数与映射（本地只有 6 篇文章）。
- 50 条截断后的具体文章集合。
- 生产 sitemap 条目数、Google 抓取与收录状态（需上线后）。

---

## 11. 线上发布与验收（2026-12-08）

### 11.1 发布记录

| 项目 | 值 |
|---|---|
| 发布分支 | `main` |
| 代码提交 | `00732f39c`（功能）→ `10c38d6df`（排序修正）→ `f3477b4d5`（补 `createdAt` 选择，最终线上） |
| 发布方式 | `deploy-aidreamcapes-release.mjs` 服务器侧构建（未使用 build window；EU 站点当时已停） |
| 部署目标 | `/www/wwwroot/aidreamcapes.com/releases/<commit>-seo`，`aidreamcapes.service` |
| 内容发布 | 生产库 `--target=production --apply --confirm=aivideosugc-blog-authors-2026-12-08`，8 个作者页 + hub 字段 |
| 边缘缓存 | 代码切换与内容写入后均执行 purge，sitemap/auth 页面已回源 |

### 11.2 线上验收结果

| 检查 | 结果 |
|---|---|
| `/blog` | 200，50 张卡片，`50 Articles`，8 个作者入口，50 条 `By 作者` |
| 作者归档 | 8 页全部 200：25 / 5 / 5 / 4 / 4 / 4 / 4 / 2，合计 53 篇 |
| 作者页元数据 | 单 `<h1>`、canonical 自指、`index, follow`、Person + CollectionPage + ItemList |
| 未进首页的 3 篇 | 通过作者页可达（53 篇全集 = 首页 50 + 作者页补齐 3） |
| 文章 byline | `Author → /blog/author/lewis-jones` 等，仅已存在链接改目标 |
| 未知作者 | 404 |
| sitemap | 820 条 URL（原 812），`/blog*` 62 条（原 54），作者页 8 条；无重复 |
| robots.txt | 未变，`/blog/author/*` 允许抓取 |
| 回归 | 首页、`/guides`、`/pricing`、`/about-us`、`/faq`、`mydreamshoots.com/blog` 均 200；sitemap 820 条 loc 唯一 |
| 部署网关 | candidate + origin 路由冒烟、媒体别名、链身份、卡片入口全部通过；`edge_purge=ok`；最终 `deployed_commit=f3477b4d5` |

### 11.3 验收中发现并修正的两个排序问题

1. 第一版用 `publishedAt ?? updatedAt ?? createdAt`：3 篇 11-29 有发布日的文章被"无日期但更新更晚"的旧文挤出 50 条。
   改为 `publishedAt ?? createdAt ?? updatedAt`，最后编辑时间不再压过更新的发布日。
2. 运行时 LivePage 查询未取 `createdAt`，导致第 1 条修正实际回退到 `updatedAt`；已在
   `site-store.ts` 的公共运行时/元数据 select 补上 `createdAt`。
   修正后：首页显示 24 条日期（24 篇有发布日全部进入前 50），被排除的 3 篇为最早创建的
   company knowledge base、press release、kids/toy 行业稿。

### 11.4 遗留

- `BLYDEYUS INC` 与 About Us 的法律主体 `BLYDEY INC` 命名是否统一，仍待站主确认；当前按既有 byline 显示并匹配两个别名。
- Google 收录需在 GSC 提交/等待抓取，sitemap 已包含 8 个作者 URL。
- 完整 `smoke-aidreamcapes-seo-contract.mjs` 在“former host”断言处失败：`aidreamcapes.com/pricing` 返回 410 而非 301。该域名为已退役地址，属于既有主机层配置，与本次博客改动无关；部署候选冒烟使用的是默认路由契约，已通过。
