# CloudFlare-ImgBed（安全加固分支）

本仓库是 [MarSeventh/CloudFlare-ImgBed](https://github.com/MarSeventh/CloudFlare-ImgBed) 的 fork，基于 2024-09-28 的 `a698c23` 版本，未跟进上游 v2 的架构重构，只做安全与可维护性加固。

原始部署教程、功能介绍与前端 DIY 说明请见上游仓库；本 README 只记录**本分支的改动内容**与部署要求。

## 改动记录

### 2026-12-29（`504cdac`）：堵住匿名上传与路径穿越僵尸键

起因：公开部署的实例被外部反复灌入 `1mb.jpg` / `5mb.jpg` / `10mb.jpg` / `20mb.jpg` 等体积测试文件，并被写入 `../../../../../../../../server.mjs` 这类路径穿越文件名。这类 KV 键一旦生成，Cloudflare 控制台、Wrangler、KV REST API（含 `bulk/delete`）都会因路径规范化或 WAF 拦截而无法读取、删除，最终只能新建 KV 命名空间迁移数据后换绑。

#### 1. 上传文件名清洗 — `functions/upload.js`

- **原问题**：直接把上传者提交的 `fileName` 拼进 KV key（`unique_index + '_' + fileName`），并原样写入 metadata，未做任何路径字符过滤。
- **改动**：新增 `sanitizeFileName()`，在生成 `fullId` 和 metadata 前统一处理——反斜杠转斜杠后只保留最后一段路径、消除连续点 `..`、去掉开头点与控制字符、截断至 200 字符。
- **效果**：正常文件名保持不变；`../../../../../../../../server.mjs` 这类输入会被清洗为 `server.mjs`，无法再产生不可删除的僵尸键。

#### 2. 删除接口改用 query 传 key — `functions/api/manage/delete/[id].js` 及前端

- **原问题**：后台删除请求把文件名直接拼在 URL 路径中（`/api/manage/delete/<name>`）。浏览器和 Cloudflare 边缘会把 `../` 当作路径跳转规范化掉，请求打不到删除接口，含特殊字符的记录在后台永远删不掉。
- **改动**：
  - 后端优先从 `?key=` 读取完整 key，缺失时回退到原有的 `params.id` 解码逻辑（兼容旧调用方式）；空 key 返回 400。
  - 前端所有 admin JS chunk（`js/*.js`）与 `admin-detail.html` 的删除、批量删除请求统一改为 `encodeURIComponent(key)` + `?key=` 形式。
- **效果**：含 `../`、`/`、`?`、`#` 等字符的历史记录也能在后台正常删除。

#### 3. 认证配置由可选改为部署必填

代码本身仍保留 `AUTH_CODE` 与 `BASIC_USER`/`BASIC_PASS` 开关机制（未设置即不校验），但本分支**把这三项目录变量视为生产环境必填**：

| 环境变量 | 作用 | 不设置的后果 |
| --- | --- | --- |
| `AUTH_CODE` | Web / API 上传认证码 | `/upload` 完全匿名开放，任何人可往图床和 Telegram 频道灌图 |
| `BASIC_USER` | 后台 Basic Auth 用户名 | `/dashboard` 与 `/api/manage/list` 对所有人可读、可删 |
| `BASIC_PASS` | 后台 Basic Auth 密码 | 同上 |

设置路径：Cloudflare Pages → 项目 `设置` → `环境变量` → `为生产环境定义变量` → 添加后**重新部署生效**。

- 认证码与密码请使用长随机字符串，**不要沿用任何公开演示站的访问码**。
- Web 端在登录页输入 `AUTH_CODE`；API / PicGo 需在上传地址后附加 `?authCode=<AUTH_CODE>`。

#### 4. README 重写

移除上游教程正文（公开教程式文档容易让人照着裸奔部署），改为本分支的改动说明与部署要求。上游教程请直接查阅 [MarSeventh/CloudFlare-ImgBed](https://github.com/MarSeventh/CloudFlare-ImgBed)。

## 部署要求

1. 准备 Telegram Bot Token、频道 ID，以及一个 Cloudflare KV 命名空间。
2. Cloudflare Pages 连接本仓库，绑定 KV 变量名为 `img_url`。
3. 按上表配置 `AUTH_CODE`、`BASIC_USER`、`BASIC_PASS`，以及 `TG_BOT_TOKEN`、`TG_CHAT_ID`。
4. 部署 / 重试部署使环境变量生效。
5. 可选加固：`ALLOWED_DOMAINS` 限制上传来源域名、`disable_telemetry=true` 关闭远端遥测；Telegram 频道发言权限收紧到管理员，怀疑 bot token 泄漏时在 BotFather 执行 `/revoke`。

## 从旧版本升级

1. `Sync fork` → `Update branch`（或 `git pull`），Cloudflare Pages 会自动部署新代码。
2. 确认 `AUTH_CODE`、`BASIC_USER`、`BASIC_PASS` 已配置并重新部署。
3. 后台若仍有历史遗留的 `../` 僵尸键，现在可直接用新版删除接口清理；若连 Cloudflare KV 控制台都无法读取该键，需新建 KV 命名空间、迁移正常记录、切换 Pages 的 `img_url` 绑定后删除旧命名空间。

> **不要把任何真实凭据写进本仓库或提交记录。**
