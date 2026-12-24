# agents.md

本文件是 AI 编码代理进入本仓库时的统一约定。**先读本文件，再改代码**。实现与本文冲突时，以本文和当前代码为准，并同步回改 4 份规格文档。

最后核对：2026-12-23 · 对应当前可运行版本（产品名「放心派」；根目录名单 + 登录页注册 + 本地 Node 后端 + 提交说明 + AI 小助手接入 DeepSeek + TRAE 公网部署 + 只读活动链接）。

## 一、项目概览

- 产品：**放心派** — 校园活动的分工与交付工具。
- 赛事：TRAE AI 创造力大赛 · 校园生活赛道。
- 核心闭环：**名单内登录 → 建活动 → 按姓名分工 → 参与者登录提交 → 总负责人验收/退回 → 消息回到个人账号**。
- 它**不是表单工具**：主体是「谁负责哪一块」，不是「谁填了一张表」。
- 三个不可替代点：任务自带提交项 / 认领率（哪几项没人接）/ 卡点定位（卡在谁那）。

## 二、当前实际状态

已实现并验证：

- 登录：只有名单内的「姓名 + 学号」能登录；姓名与学号必须来自同一行。登录页可注册新账号，注册写入名单后自动登录。
- 总负责人：创建活动的人就是总负责人，按账号判定，可改名、删除、分工、验收。
- 参与者：被写进分工负责人姓名的人，登录后首页出现「我的分工」；可上传材料、填写提交说明、重新提交。
- 消息：退回/验收写进每位负责人自己的账号；参与者上传后给总负责人写一条未读提醒。
- 活动链接：`/#/share?d=...` 是**公开只读快照**，未登录也能看，页面上没有任何操作按钮。
- AI 小助手：首页右下角入口，可对话并读取当前账号的分工/负责活动；后端只把当前用户可见的数据交给模型。已接入 DeepSeek，线上与本地均可返回真实模型回答。
- 公网部署：`https://37opw8fqyvttcyqv9h2.traesite.cn`（TRAE FunctionWeb，所有人可见，运行时数据在临时目录，重启重置）。
- 数据：活动、部门、分工、提交项、附件、消息、账号、会话全部落库。
- 上传限制：单文件 ≤ 1.5MB，每条分工最多 3 个文件，请求体 ≤ 8MB。

未接入 / 已移除：

- AI 拆分工未实现；`/a/:id/ai` 仍是手工「活动分工」确认页。AI 小助手只做任务分析与问答。
- AI 走 OpenAI 兼容接口，当前为 DeepSeek；未配置 `AI_API_KEY` 时自动退回本地任务分析，不影响使用。
- 已移除邮件通知、邮箱收集、提交链接入口。`/t/:token` 仅为历史链接保留，正常流程不再生成。
- 未实现导出 CSV、催办 UI、模板复用、多组织者。
- 不做公开报名、多租户、即时通讯。

## 三、运行方式

本机 Node 不在 PATH；npm 走 `C:\node.js\node_modules\npm\bin\npm-cli.js`。

```powershell
# 构建前端（生成 frontend/index.html 单文件）
cd frontend
& "C:\node.js\node.exe" "C:\node.js\node_modules\npm\bin\npm-cli.js" run build

# 启动后端（仓库根目录）
& "C:\node.js\node.exe" backend\server.mjs
```

AI 小助手使用 OpenAI 兼容接口，Key 只放后端环境变量（当前选用 DeepSeek）：

```powershell
$env:AI_API_KEY='你的 Key'
$env:AI_BASE_URL='https://api.deepseek.com/v1'   # 换成服务商地址，需兼容 /chat/completions
$env:AI_MODEL='deepseek-chat'                    # 换成服务商模型名
& "C:\node.js\node.exe" backend\server.mjs
```

TRAE 线上版本的部署运行环境已注入 DeepSeek Key（`AI_BASE_URL=https://api.deepseek.com/v1`、`AI_MODEL=deepseek-chat`），线上 AI 走真实模型；本地未设置这些环境变量时仍退回本地任务分析。

- 本机：`http://localhost:8787`
- 同一 Wi-Fi：`http://<电脑局域网IP>:8787`
- 后端监听 `0.0.0.0:8787`，同时托管 `frontend/index.html` 和 `/uploads/*`。
- 前端在任意 http(s) 页面（除 5173/4173 开发端口）自动走同源后端；否则退回浏览器本地演示模式。
- 开发：`npm run dev`，访问 `http://localhost:5173/`，会跳到 `frontend/app/index.html`。

**网络说明**：本机路由器 WAN 是 `10.24.30.12`（运营商 CGNAT），外网无法直连本机；Cloudflare / Tailscale / Supabase 在该网络被阻断，不要再尝试 UPnP 端口映射。需要跨网访问时，使用 TRAE 部署（FunctionWeb），但运行时数据在实例临时目录，重启或重新部署会重置。

零依赖单文件版：`node paihuo-standalone.mjs`。前端、后端、默认名单全部在一个文件里；首次运行在文件旁生成 `paihuo-data/`（`db.json`、`uploads/`、`allowed-users/可登录名单.csv`）。它是当前构建的快照，源码改动后需要重新生成。

Docker：`Dockerfile` 监听 8080，`DATA_DIR=/data`，会把根目录的 `可登录名单.csv` 打进镜像；`db.json`、`uploads` 放在挂载卷中。VOLUME 中的名单可用 `USERS_FILE` 覆盖。

## 四、登录与名单

- 名单文件：项目根目录 `可登录名单.csv`（可用 `USERS_FILE` 指向别处）。一行一个账号：`姓名,学号`。
- 也支持 `USERS_DIR` 名单文件夹，放多个 `.csv` / `.txt` / `.json`；仅在根名单文件不存在时才读取。
- 根名单文件是唯一默认来源；修改后重启后端生效。
- 注册：登录页「注册新账号」→ `register` RPC。姓名 1-20 字且不含空格/标点；学号 4-20 位字母、数字、下划线或短横线，且不能与已有学号重复；成功后追加到名单文件并直接登录。
- 登录必须**同一行的姓名与学号完全对应**；姓名会忽略空格和零宽字符，学号会忽略空白。
- 错误码：`student_id_not_found`（学号不在名单）、`name_mismatch`（姓名对不上）。
- 登录态存在 **sessionStorage**：当前标签页刷新保持登录；新开标签页、重开浏览器需要重新登录。服务端会话 30 天，仅作校验。
- 退出会同时清除本地会话和服务端会话。

## 五、角色与权限

| 角色 | 判定 | 可做 | 不可做 |
| --- | --- | --- | --- |
| 总负责人 | `activity.owner_user_id = 当前用户` | 改/删活动、增删分工、验收/退回、看上传提醒 | — |
| 参与者 | 分工负责人姓名包含当前用户姓名 | 看自己的分工、上传/删除自己的材料、重新提交 | 改活动、看别人的提交、验收 |
| 访客 / 非参与人员 | 打开 `/share` 链接 | 只读查看活动详情 | 任何操作 |

- 历史活动若没有 `ownerUserId`，才回退到本机 `ownerToken`；新活动只认账号。
- 同一浏览器切换账号时，旧 `ownerToken` 不得让新账号获得负责人权限。

## 六、目录结构（实际）

```text
agents.md                    本文件
可登录名单.csv               登录名单（唯一默认来源）
01-参赛方案.md ... 04-UI设计文档.md   规格文档
frontend/
├─ index.html                构建产物（单文件，后端直接托管）
├─ app/index.html            开发入口
├─ scripts/package.mjs       构建后写入 frontend/index.html
├─ scripts/clean-tmp.mjs     清理 Vite 配置临时文件（predev/prebuild 自动执行）
└─ src/
   ├─ app/router.tsx         11 条路由
   ├─ app/layout.tsx         登录门禁；/share 例外公开
   ├─ pages/                 Login Home NewActivity JoinActivity ActivityDetail
   │                         EditActivity AiConfirm Join SharedActivity Archive
   ├─ components/            AiAssistant ProgressRing ActivityView TaskReviewSheet
   ├─ hooks/                 useAuth useDataSource
   ├─ lib/                   dataTypes dataSource localDataSource
   │                         supabaseDataSource session format newDraft share clipboard
   └─ styles/                design.css（唯一样式来源）globals.css
backend/
├─ server.mjs                零依赖 Node 后端（RPC + 静态页 + 附件）
├─ migrations/               001_init → 002_app_backend → 003_owner_messages → 004_auth
└─ data/                     运行时数据（已 gitignore）
   ├─ db.json                活动/分工/账号/会话/消息
   └─ uploads/               附件文件
```

不要新增无关顶层文件；不要删除或移动 4 份规格文档。

## 七、技术栈与架构边界

| 层 | 实际选择 |
| --- | --- |
| 前端 | React 18 + TypeScript + Vite 5 |
| 样式 | 纯 CSS（`src/styles/design.css`，OKLCH 变量），**不用 Tailwind** |
| 数据 | TanStack Query v5 + `DataSource` 接口 |
| 后端 | 零依赖 Node `backend/server.mjs`；Supabase 为可选蓝图 |
| 部署 | 单文件 HTML + Node 单进程；或 Docker |
| 表单 | 受控 React state，不用 react-hook-form / zod |

边界：

1. 前端不直连表；本地走 `/rest/v1/rpc/<fn>`，Supabase 走同名 RPC。
2. `src/lib/dataSource.ts` 是唯一读写接口；页面不得绕过。
3. 不在前端写死任何密钥、账号密码、外部服务 Key。
4. 不引入第二个后端、第二套鉴权或表单引擎。
5. 单文件上传 ≤ 1.5MB、每条分工 ≤ 3 个文件；这是前后端共同限制。

## 八、数据模型

### 8.1 本地 Node（`backend/data/db.json`）

| 集合 | 关键字段 |
| --- | --- |
| `activities` | id, title, kind, startsAt, endsAt, note, ownerToken, ownerUserId, status, archivedAt |
| `departments` | id, activityId, name, sort, headcount |
| `tasks` | id, activityId, departmentId, seq, title, assigneeName, assigneeNames[], dueAt, status, reviewNote, reviewedAt, submitNote |
| `fields` | id, taskId, label, type, required, active, sort |
| `submissions` | id, taskId, fieldId, valueText, fileUrl, status, submittedAt |
| `attachments` | id, taskId, name, mime, size, path, uploadedAt, uploaderUserId |
| `appUsers` | id, name, studentId, createdAt |
| `sessions` | token, userId, createdAt, expiresAt |
| `messages` | id, userId, activityId, taskId, type, title, body, createdAt, readAt |

### 8.2 Supabase（可选）

依次执行 `001_init.sql` → `002_app_backend.sql` → `003_owner_messages.sql` → `004_auth.sql`。

- 001：8 张基础表 + RLS + 基础 RPC。
- 002：新增 `note`、`headcount`、`assignee_names`、验收字段、`task_attachment`，并重定义应用层 RPC。
- 003：总负责人按 token 聚合待验收消息。
- 004：`app_user` / `app_session` / `app_message`、`activity.owner_user_id`，以及登录、我的分工、按人消息 RPC。

### 8.3 进度口径（唯一答案）

| 概念 | 定义 |
| --- | --- |
| 提交项完成 | 该字段存在 `submitted` 或 `approved` 的提交 |
| 任务完成 | `status='done'`，或所有 active 字段都已有提交 |
| 部分提交 | 至少 1 项已交未齐，显示 `done/total` |
| 未认领 | `assigneeName` 为空 |
| 逾期 | `dueAt < now()` 且任务未完成 |
| 整体进度 | 已完成任务数 /（总任务数 − 已取消任务数） |

## 九、RPC 与消息

- 登录：`login` / `register` / `me` / `logout`。
- 我的：`list_my_activities` / `list_my_tasks` / `get_my_task` / `submit_my_field` / `add_my_attachment` / `remove_my_attachment` / `update_my_task_note`。
- 消息：`list_messages` / `mark_messages_read`。
- AI：`ai_chat`（`p_session`、`p_message`、`p_history`）；后端自动附带当前用户分工与负责活动。
- 负责人：`create_activity_as_user` / `get_activity_as_user` / `update_activity_as_user` / `delete_activity_as_user` / `upsert_task_as_user` / `delete_task_as_user` / `accept_task_as_user` / `reject_task_as_user`。
- 历史 token 接口保留但 UI 不再使用：`issue_task_token` / `get_task_by_token` / `submit_field` / `add_task_attachment` / `remove_task_attachment` / `list_owner_activities` / `list_owner_messages`。

消息类型：

| 类型 | 收件人 | 触发 |
| --- | --- | --- |
| `upload` | 活动总负责人 | 参与者上传材料（同一条分工未读只保留一条） |
| `rejected` | 每位负责人账号 | 总负责人退回，正文是退回原因 |
| `accepted` | 每位负责人账号 | 总负责人验收通过 |

## 十、运行与验证

| 动作 | 命令 / 操作 | 通过标准 |
| --- | --- | --- |
| 类型检查 | `npm run typecheck`（在 frontend） | 退出码 0 |
| 构建 | `npm run build`（在 frontend） | 生成单文件 `frontend/index.html` |
| 启动 | `node backend/server.mjs` | 8787 可访问，`/health` 返回 ok |
| 登录 | 名单账号登录 | 成功进入首页；错误提示能区分学号/姓名问题 |
| 注册 | 登录页「注册新账号」，填新姓名 + 新学号 | 自动登录；重启后端后仍能登录；重复学号、非法姓名/学号被拒绝 |
| 黄金路径 | 负责人建活动→分工→参与者提交→负责人退回→参与者重传→验收 | 步步有消息/状态变化 |
| 只读链接 | 未登录打开 `/share?d=...` | 能看到详情，无任何按钮 |
| AI 小助手 | 首页右下角入口，问「分析我的任务」 | 能读到本人的分工；未配置 Key 时返回本地分析 |

提交前检查：`tsc --noEmit`、`vite build`、黄金路径、手机同 Wi-Fi 打开。

## 十一、UI 与文案

- 暖调中性色、无阴影、hairline 分隔、列表是线不是卡片。
- 不使用任务编号 `#A-01`；列表直接从任务名开始。
- 不用 emoji、渐变、毛玻璃、霓虹色、外部字体/图标库。
- 零感叹号；不出现「智能 / 一键 / 赋能 / 轻松 / 高效」；CTA = 动词 + 对象。
- 触控区 ≥44×44；正文 15px 起；焦点环 2px accent；尊重 `prefers-reduced-motion`。
- 每个页面具备 loading / empty / error 三态；错误文案说人话，不暴露堆栈。

## 十二、清理与数据卫生

- `backend/data/` 是运行时数据，**不进仓库**；不要提交 `db.json`、`uploads/`。
- 根目录 `可登录名单.csv` 是配置而不是运行时数据，可以提交；公开仓库里的示例名单需脱敏。
- 删除活动必须走接口（会级联删分工、提交、附件文件和消息），不要只手删 `db.json` 一行。
- 测试产生的活动（如标题为 `1`、`测试`）在交付前清理；保留真实演示数据需在文档中注明。
- 构建产物 `frontend/dist/` 可随时重建；`frontend/index.html` 是后端实际托管的文件。
- 已删除：`frontend/src/lib/notify.ts`（邮件）、`backend/port-forward.mjs`（CGNAT 下无效）、`backend/data/users.json`（旧回退名单）。

## 十三、禁止事项

- 不声称实现了未实现的功能；AI 对话已实现，但 AI 拆分工、邮件、导出仍不在当前版本。
- 不在前端或仓库写入密钥、token、真实学生隐私数据。
- 不绕过 `DataSource` 直接 fetch 表，不引入 Tailwind / 第二套鉴权。
- 不删除或重写 4 份规格文档来「让文档好看」；文档必须与代码同步。
- 不在截止日当天部署；不承诺当前网络下无法验证的跨网能力。

## 十四、文档索引

| 文档 | 权威范围 |
| --- | --- |
| `01-参赛方案.md` | 赛事规则、评分、竞争格局、排期、红线 |
| `02-需求文档-PRD-v1.0.md` | 产品定义、角色、功能、流程、边界 |
| `03-开发文档-TDD-v1.0.md` | 技术栈、数据模型、RPC、部署、验收 |
| `04-UI设计文档.md` | token、组件、页面、状态矩阵、文案 |

冲突裁决：**代码与 03 技术 > 02 业务 > 04 视觉 > 01 动机**。改实现后必须同步文档。
