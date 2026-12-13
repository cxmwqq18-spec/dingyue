---
name: release-deployment
description: 本仓库（dingyue / AIVideosUGC）两台站点的发布手册：aidreamcapes 前台（预构建 prebuilt）与 mydreamshoots 后台（服务器端构建，deployment-repo 中转）。当需要部署代码、核对线上版本、回滚、或排查发布失败时使用。包含并行检查、命令原文、已知坑（deployment-repo 脏状态、bundle 流程、next-env 噪声）与回滚点。
metadata:
  type: runbook
---

# 发布手册（前端 aidreamcapes / 后台 mydreamshoots）

> 目标：每次发布照此执行，不重新摸索。**同一发布机禁止并行发布，两台站点必须串行**。

---

## 0. 通用前置（每次必做）

```bash
cd /Users/a1/orca/workspaces/dingyue/main-ws-integration
git fetch origin
git status --short            # 必须干净（next-env.d.ts 噪声用 git checkout -- 还原）
git rev-parse HEAD origin/main # 必须一致（落后就先合并/拉取）
```

**并行检查（5 项，任一命中先协调）**

```bash
ssh -p 11765 -i ~/.ssh/ai_project_198_200_50_8_ed25519 root@204.77.130.125 '
  R=/www/wwwroot/aidreamcapes.com
  echo "current=$(readlink -f $R/current | xargs basename)"
  echo "deployed=$(cat $R/current/.deployed-commit)"
  echo "builds=$(ps aux | grep -E \"next build|build-production|deploy-\" | grep -v grep | wc -l)"
  ls -lt $R/releases | head -3
  systemctl is-active aidreamcapes.service'
```

命令需要这两个环境变量（脚本默认走 22 端口会失败）：

```bash
export AI_PROJECT_SSH_KEY_PATH=/Users/a1/.ssh/ai_project_198_200_50_8_ed25519
# 前端脚本内置 11765；后台脚本需要显式传 HOST/PORT
```

---

## 1. 前端 aidreamcapes（预构建 prebuilt，零停机）

```bash
# 1) 预构建（要求 tracked 树干净；隔离工作树最稳）
WT=/private/var/folders/_w/l7qb3zvn2m70p3qtmkphxp580000gn/T/opencode/rel-<short>
git worktree add --detach "$WT" <full-sha>
ln -sfn /Users/a1/orca/workspaces/dingyue/prawn/node_modules "$WT/node_modules"
cp .env.local "$WT/.env.local"
cd "$WT" && AI_PROJECT_SSH_KEY_PATH=$AI_PROJECT_SSH_KEY_PATH \
  node scripts/build-aidreamcapes-prebuilt.mjs --commit=<full-sha>

# 2) 发布（候选端口冒烟 → 切换 → migrate → 重启 → 校验）
AI_PROJECT_SSH_KEY_PATH=$AI_PROJECT_SSH_KEY_PATH \
  node scripts/deploy-aidreamcapes-release.mjs \
  --commit=<full-sha> \
  --prebuilt-build="$WT/.next-build" \
  --apply --confirm=deploy-aidreamcapes
```

发布脚本会拒绝：`commit != origin/main`、首页 TDK 被改、公共资源字节不一致。

**校验**

```bash
ssh ... 'R=/www/wwwroot/aidreamcapes.com;
 echo $(cat $R/current/.deployed-commit);
 systemctl is-active aidreamcapes.service;
 for p in / /blog /site/aidreamcapes/app/create/home; do
   curl -s -o /dev/null -w "$p %{http_code}\n" -H "Host: www.aivideosugc.com" \
     -H "X-Forwarded-Proto: https" --max-time 20 "http://127.0.0.1:3013$p"; done'
```

**回滚**：`ln -sfn /www/wwwroot/aidreamcapes.com/releases/<上一版>-seo current` + `systemctl daemon-reload && systemctl restart aidreamcapes.service`。

---

## 2. 后台 mydreamshoots（服务器端构建 + deployment-repo 中转）

### 关键结构（踩过的坑）

- `/www/wwwroot/mydreamshoots.com/app` **就在 deployment-repo 里面**（`git rev-parse --show-toplevel` = deployment-repo），不是独立仓库。
- 该仓库：非 bare、`receive.denycurrentbranch=refuse`、origin 指向它自己、**服务器连不上 GitHub**。
- 它的工作树长期处于脏状态（历史上被删掉大量 `public/**`、`scripts/**`、`docs/**` 后 `git add -A`，约 2900 条暂存改动）。**永远不要 `git reset --hard`**，会瞬间恢复上千个 public 媒体文件。
- 发布脚本要求 `git rev-parse origin/main == commit`，所以必须先把 `refs/heads/main` 指到目标提交。

### 步骤

```bash
# 1) 本地打增量 bundle（必须带 ref，纯 range 会被判定 empty）
git fetch origin
git branch -f deploy-tip <full-sha>
git bundle create /tmp/rel-<short>.bundle deploy-tip ^<server-current-sha>
scp -P 11765 -i $AI_PROJECT_SSH_KEY_PATH /tmp/rel-<short>.bundle root@204.77.130.125:/tmp/

# 2) 服务器：把对象送进 deployment-repo，只移动 refs/heads/main（不动工作树）
ssh -p 11765 -i $AI_PROJECT_SSH_KEY_PATH root@204.77.130.125 '
  B=/www/wwwroot/mydreamshoots.com/deployment-repo; cd $B
  git fetch /tmp/rel-<short>.bundle "refs/heads/deploy-tip:refs/bundle/<short>"
  git update-ref refs/heads/main <full-sha>
  git fetch --prune origin "+refs/heads/main:refs/remotes/origin/main"
  echo "HEAD=$(git rev-parse --short HEAD) origin/main=$(git rev-parse --short origin/main)"
  git cat-file -e <full-sha>^{commit} && echo "commit OK"'

# 3) 发布（服务器端：prisma generate → npm run build → migrate → 候选 3910 → 切换 → 重启）
AI_PROJECT_SSH_HOST=204.77.130.125 AI_PROJECT_SSH_PORT=11765 AI_PROJECT_SSH_KEY_PATH=$AI_PROJECT_SSH_KEY_PATH \
  node scripts/deploy-release.mjs --target=production \
  --commit=<full-sha> --apply --confirm=deploy-production
```

注意：这一台是**服务器端构建**，约 10–20 分钟；构建期间后台不停机，切换前会跑候选端口校验。配置文件（`.env.local`）从 `app/.env.local` 复制到 release。

**校验**

```bash
ssh ... 'R=/www/wwwroot/mydreamshoots.com;
 echo $(cat $R/current/.deployed-commit); systemctl is-active mydreamshoots.service;
 curl -s -o /dev/null -w "home %{http_code}\n" -H "Host: www.mydreamshoots.com" --max-time 20 http://127.0.0.1:3010/;
 curl -s -o /dev/null -w "platform %{http_code}\n" -H "Host: mydreamshoots.xyz" --max-time 20 http://127.0.0.1:3010/platform;
 for s in "包含上游已下线" "计费访问令牌" "每页 20"; do echo "$s -> $(grep -rl "$s" $R/current/.next-build | wc -l)"; done'
```

`/platform` 未登录时返回 307（跳登录页）属正常。

**回滚**：`ln -sfn /www/wwwroot/mydreamshoots.com/releases/<上一版> current` + `systemctl daemon-reload && systemctl restart mydreamshoots.service`。

---

## 3. 运行期事实（排查时先看这些）

| 事实 | 说明 |
|---|---|
| 两个服务共用一个 Postgres | 迁移只需在一次发布中执行；`prisma migrate deploy` 在各自脚本里 |
| 维护 cron | `*/30 * * * * cd /www/wwwroot/mydreamshoots.com/current && node scripts/ai-channel-cron.mjs`（探活 + 目录同步 + 告警） |
| 线上入口 | aidreamcapes 监听 `127.0.0.1:3013`；mydreamshoots 监听 `127.0.0.1:3010` |
| 外网复核不可靠 | 本机访问 `www.aivideosugc.com` 常被 Cloudflare reset → 用服务器回环 + `Host` 头 |
| `next-env.d.ts` / `tsconfig.json` | `next dev` 会改写，属工具链噪声，提交/构建前 `git checkout --` 还原 |
| `tmp/` | 已被 git 忽略，验证脚本都放这里，不进提交 |

## 4. 一次性速查

```bash
# 两台当前版本
ssh ... 'for s in aidreamcapes mydreamshoots; do R=/www/wwwroot/$s.com;
  printf "%s %s %s\n" "$s" "$(cat $R/current/.deployed-commit)" "$(systemctl is-active $s.service)"; done'

# 是否落后 origin/main
cd <repo> && git fetch origin && for c in $(ssh ... 'cat /www/wwwroot/aidreamcapes.com/current/.deployed-commit; cat /www/wwwroot/mydreamshoots.com/current/.deployed-commit')
  do git merge-base --is-ancestor $c origin/main && echo "$c <= origin/main" || echo "$c NOT in origin/main"; done
```
