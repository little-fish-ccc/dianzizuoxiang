# 电子佐飨 · 部署手册

> 用途：在任意新对话里发布/更新本应用，不需要登录 GitHub，复制文中的指令模板即可。
> 最后更新：2026-11-30（对应线上版本 v20261129d）

---

## 一、固定信息

| 项目 | 值 |
|---|---|
| 线上网址 | https://little-fish-ccc.github.io/dianzizuoxiang/ |
| GitHub 用户名 | `little-fish-ccc` |
| 仓库 | `little-fish-ccc/dianzizuoxiang`（Public） |
| 源码目录 | `/workspace/电子佐飨` |
| 分支 | `main` |
| Pages 类型 | legacy（branch: main, path: /） |
| 当前版本号 | `20261129d` |

**源码即仓库**：仓库 `main` 分支就是最新源码。新沙箱里如果没有 `/workspace/电子佐飨`，直接 `git clone` 这个仓库即可。

---

## 二、指令模板一：全量发布（首次或重构后）

```
帮我把应用发布到 GitHub Pages，做成固定网址长期使用。

【账号与目标】
- GitHub 用户名：little-fish-ccc
- 仓库：dianzizuoxiang（Public）
- Token：ghp_（我在下一条消息发给你）
- 目标网址：https://little-fish-ccc.github.io/dianzizuoxiang/

【源码位置】
- 优先用 /workspace/电子佐飨；如果这个目录不存在，先
  git clone https://github.com/little-fish-ccc/dianzizuoxiang.git 到该路径，
  main 分支就是最新源码。

【技术硬约束（已实测，务必遵守）】
1. 禁止使用 git push。这台机器上 github.com:443 会被 DNS 解析到
   20.6.7.17 并 connection reset（官方 IP 应为 140.82.116.3）。
   统一走 GitHub Git Data API（api.github.com 稳定）：
   POST /git/blobs 逐文件(base64) → POST /git/trees → POST /git/commits
   → PATCH /git/refs/heads/main
2. 空仓库调 /git/blobs 会返回 409 "Git Repository is empty"，
   必须先用 Contents API PUT 一个文件（如 .gitignore）建初始 commit。
3. 写操作失败要重试并打印真实报错，不要静默跳过、不要反复盲目重试。
4. token 不得写入任何仓库文件或 .git/config；完成后在线上资源里
   grep 确认没有 ghp_ 泄漏。
5. 版本号：index.html 里 css/js 引用格式 ?v=YYYYMMDDx，改代码必须递增。
6. PWA 要求：manifest.json（start_url 和 scope 都用 "./"，display standalone）、
   sw.js（导航网络优先、静态资源按 ?v= 缓存、离线回落）、
   icons/ 四件套（192 / 512 / maskable-512 / apple-touch-icon）。
7. 必须有 .nojekyll。

【执行顺序】
1. GET /repos/{owner}/{repo} 检查仓库；404 则
   POST /user/repos {"name":"dianzizuoxiang","private":false}
2. 按上面方式把全部文件提交到 main
3. 开 Pages：POST /repos/{owner}/{repo}/pages
   {"source":{"branch":"main","path":"/"}}（409 表示已开，忽略即可）
4. 轮询 GET /pages 到 status=built，同时 curl 站点直到 200
5. 验收（缺一不可）：
   - Playwright 打开线上 URL：标题、版本号、manifest 200、图标 200、
     SW scope 正确且 activated、核心功能可用、控制台零报错
   - 断网 reload：页面能开、localStorage 数据还在
   - md5sum 对比本地与线上每个文件，必须一致
6. 把最终网址发我。

【收尾提醒】
- 数据按域名存，换域名后要导出 JSON 再导入；密码也要重设
- 提醒我撤销 token
```

---

## 三、指令模板二：日常更新版本（最常用）

```
发布更新到 little-fish-ccc.github.io/dianzizuoxiang/
仓库 little-fish-ccc/dianzizuoxiang，token：ghp_（下一条发）
源码 /workspace/电子佐飨（没有就 clone 这个仓库）
注意：这机器 git push 会被 connection reset，必须走 Git Data API 推 main；
空仓库要先 Contents API 建初始 commit。
推前递增 ?v= 版本号，推后开 Pages、Playwright 验线上、md5 逐文件对比。
```

---

## 四、今天的坑与解法（别重复踩）

### 1. `git push` 被 connection reset

- **现象**：`fatal: unable to access ...: Recv failure: Connection reset by peer`
- **根因**：这台机器把 `github.com` 解析成了 `20.6.7.17`，不是官方 IP
- **探测**：`curl --resolve github.com:443:140.82.116.3 https://github.com/` 可通
- **解法**：改 `/etc/hosts` 加 `140.82.116.3 github.com`（仍间歇失败），
  **最终可靠方案是走 Git Data API**（`api.github.com` 一直 200）

### 2. 空仓库不能建 blob

- **现象**：`409 {"message":"Git Repository is empty."}`
- **解法**：先 `PUT /repos/{o}/{r}/contents/.gitignore` 建初始 commit，
  再走 blobs → trees → commits → PATCH ref

### 3. 建仓库需要 Administration 权限

- fine-grained token 只给 Contents 时，`POST /user/repos` 和 `git push` 全 403
- classic token（`ghp_`）勾 `repo` 即可建仓库 + 推送 + 开 Pages

### 4. 换域名 = 数据清零

- localStorage / IndexedDB 按域名隔离，`*.workbuddy.link` 与
  `github.io` 不互通，必须导出 JSON 再导入

### 5. PWA 在子路径下必须用相对路径

- `start_url` 和 `scope` 写 `"./"`，不能写 `"/"`（否则落到域名根目录）
- Service Worker 注册用相对路径 `'sw.js'`

---

## 五、验收清单

发布后逐项核对，缺一不可：

- [ ] `curl -s -o /dev/null -w "%{http_code}"` 站点返回 **200**
- [ ] `GET /repos/{o}/{r}/pages` → `status: built`
- [ ] Playwright 打开线上 URL，标题 `电子佐飨`、版本号与本地一致
- [ ] `manifest.json` 200，`start_url` / `scope` 为 `./`，`display: standalone`
- [ ] 4 个图标全部 200 且 `content-type: image/png`
- [ ] Service Worker `activated`，scope 为 `/dianzizuoxiang/`
- [ ] 核心功能可用（番/影视/其他/榨菜/友人帐、挖一挖、详情页 ✕ 关闭）
- [ ] 控制台零 JS 报错、零失败请求
- [ ] 断网 reload 后页面能开、数据还在
- [ ] md5sum 逐文件对比本地与线上一致
- [ ] 线上资源 grep `ghp_` 命中数为 **0**

---

## 六、token 安全

| 做法 | 说明 |
|---|---|
| 部署完立刻撤销 | https://github.com/settings/tokens → Delete |
| 用 fine-grained token | 限定 Only select repositories → dianzizuoxiang |
| fine-grained 需勾权限 | Administration (RW)、Contents (RW)、Pages (RW) |
| 不要写进文件 | 仓库文件、`.git/config`、脚本里都不要硬编码 |
| 视为一次性凭据 | 每次部署新生成，用完即弃 |

---

## 七、数据备份（重要）

数据只存在用户浏览器的本地存储里，**链接挂了不等于数据丢了，但清缓存会真丢**。

- 应用内：`⋯` → **下载 JSON** / **复制 JSON**
- 超过 7 天未导出：进应用会提醒一次（一天最多一次）
- 数据抽屉底部显示「上次备份 N 天前」

建议每次录完重要内容就导出一次，存备忘录 / 自己微信 / 网盘。

---

## 八、PWA 安装

| 平台 | 步骤 |
|---|---|
| iOS | Safari 打开 → 分享 → 添加到主屏幕 |
| Android | Chrome 打开 → 菜单 → 安装应用 |

装好后有图标、全屏显示、断网可用。

---

## 九、版本历史

| 版本 | 内容 |
|---|---|
| `20260828a` | 锁屏免密窗口 30 分钟；过去时归档修复；挖一挖随机大屏 |
| `20260828b` | 锁屏删除「忘记密码」重置入口 |
| `20260828c` | `applyFinishRule` 尊重显式时态（修番「过去时」丢失真因） |
| `20260828d` | 备份提醒（`lastExportAt` / `daysSinceExport` / 到期提示） |
| `20260828e` | 详情页补 ✕ 退出按钮（全栏目统一） |
| `20261129a` | PWA 化（manifest + sw.js + 图标）、部署到 GitHub Pages |
| `20261129b` | 数据导入支持直接选择 .json 文件（读取→预览条数→选覆盖/合并） |
| `20261129c` | 导入按钮去 emoji、文件名提示加深（无 emoji 字体环境不再显示方框） |
| `20261129d` | 番/影视剧/其他 新增第五个时态「已放弃」：卡片可直接放弃、可重新开看；放弃优先级高于「已看完归档」，不会被推回过去时 |
| `20261202a` | 「放弃」不再放卡片/详情按钮，统一收进编辑页的「放在哪个时态」下拉；卡片底部操作栏无按钮时不渲染；切到现在时自动取消「已看完」（修「选现在时却存进过去时」）；补 `.muted/.tiny` 样式 |

改代码时把版本号改成当天日期 + 递增字母，例如 `20261201a`。
