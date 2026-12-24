# 开发文档 TDD · 放心派

> 技术设计与实现规格
> 版本 v1.2（实现对齐版）· 2026-12-12
> 对应《02-需求文档-PRD-v1.0》与当前代码

---

## 1. 技术栈（实际）

| 层 | 选择 | 说明 |
| --- | --- | --- |
| 前端 | React 18 + TypeScript + Vite 5 | 严格模式，单文件构建 |
| 样式 | 纯 CSS | `src/styles/design.css`，OKLCH 变量，无 Tailwind |
| 数据 | TanStack Query v5 | 缓存、失效、轮询 |
| 表单 | 受控 React state | 无 react-hook-form / zod |
| 后端 | 零依赖 Node（`backend/server.mjs`） | 同源 RPC + 静态页 + 附件 |
| 可选后端 | Supabase Postgres RPC | 001–004 迁移，未配置时不启用 |
| 部署 | Node 单进程 / Docker / 单文件 HTML | 无服务器函数依赖 |

**当前未接入**：邮件服务、对象存储、AI 拆分工。AI 小助手已接入 DeepSeek（OpenAI 兼容接口）；未配置 Key 时使用本地任务分析。前端构建产物不含任何密钥。

## 2. 鉴权模型

| 角色 | 凭据 | 权限 |
| --- | --- | --- |
| 总负责人 | 登录会话；活动内 `owner_user_id` | 该活动全部读写、验收/退回 |
| 参与者 | 登录会话；姓名匹配 `task.assignee_names` | 只读写自己的分工与材料 |
| 访客 | 无 | 只能打开 `/share` 只读快照 |

- 登录：`login(name, studentId)` → `{ token, user }`；token 为 32 字节随机值，服务端存 `app_session`，有效期 30 天。
- 注册：`register(name, studentId)` 校验姓名/学号格式与学号唯一后，追加到名单文件（默认根目录 `可登录名单.csv`，可用 `USERS_FILE` 指向别处；仅当该文件不存在时才读取 `USERS_DIR` 下的名单），返回与登录相同的 `{ token, user }`。
- 前端 token 存 `sessionStorage`（每个标签页独立），刷新保持、新开标签页重新登录；退出时调用 `logout`。
- 后端每个 RPC 通过 `p_session` 重新取用户；失效返回 401 `unauthorized`，前端清会话回登录页。
- 旧 `owner_token` / `task_token` 仅用于历史活动与历史链接；新流程不签发提交链接。
- 权限判定顺序：活动有 `owner_user_id` 时只认账号；没有时才回退本机 `owner_token`。

## 3. 目录结构

```text
可登录名单.csv               登录名单（根目录，唯一默认来源）
frontend/
├─ index.html                 单文件构建产物（后端托管）
├─ app/index.html             开发入口
├─ scripts/package.mjs        构建后复制为 frontend/index.html
├─ scripts/clean-tmp.mjs      清理 vite.config.ts.timestamp-*.mjs 残留
└─ src/
   ├─ app/router.tsx          11 条路由
   ├─ app/layout.tsx          登录门禁；/share 公开
   ├─ pages/
   │  ├─ Login.tsx            姓名 + 学号
   │  ├─ Home.tsx             我的活动 / 我的分工 / 消息
   │  ├─ NewActivity.tsx      建活动
   │  ├─ JoinActivity.tsx     通过分享码加入（历史能力）
   │  ├─ ActivityDetail.tsx   活动详情 + 验收面板
   │  ├─ EditActivity.tsx     修改活动/部门/分工
   │  ├─ AiConfirm.tsx        活动分工确认（手工，不调模型）
   │  ├─ Join.tsx             参与者提交（/task/:id；兼容 /t/:token）
   │  ├─ SharedActivity.tsx   公开只读链接
   │  └─ Archive.tsx          已结束活动
   ├─ components/             AiAssistant / ProgressRing / ActivityView / TaskReviewSheet
   ├─ hooks/                  useAuth / useDataSource
   ├─ lib/                    dataTypes dataSource localDataSource
   │                          supabaseDataSource session format newDraft share clipboard
   └─ styles/                 design.css / globals.css
backend/
├─ server.mjs                 RPC、静态页、附件、登录、消息
├─ migrations/001_init.sql
├─ migrations/002_app_backend.sql
├─ migrations/003_owner_messages.sql
├─ migrations/004_auth.sql
└─ data/                     db.json / uploads
```

## 4. 数据模型

### 4.1 本地 Node（`db.json`）

```
activities(id, title, kind, startsAt, endsAt, note, ownerToken, ownerUserId, status, archivedAt, createdAt)
departments(id, activityId, name, sort, headcount)
tasks(id, activityId, departmentId, seq, title, assigneeName, assigneeNames[],
      assigneeContact, dueAt, status, taskToken, nudgeCount, reviewNote, reviewedAt, submitNote)
fields(id, taskId, label, type, required, active, sort)
submissions(id, taskId, fieldId, valueText, fileUrl, status, submittedAt)
attachments(id, taskId, name, mime, size, path, uploadedAt, uploaderUserId)
appUsers(id, name, studentId, createdAt)
sessions(token, userId, createdAt, expiresAt)
messages(id, userId, activityId, taskId, type, title, body, createdAt, readAt)
```

### 4.2 Supabase（按顺序执行）

| 迁移 | 内容 |
| --- | --- |
| `001_init.sql` | 8 张基础表、索引、RLS、基础 RPC |
| `002_app_backend.sql` | 活动备注/部门人数/多人负责人/验收字段；`task_attachment`；应用层 RPC |
| `003_owner_messages.sql` | 按 `owner_token` 聚合待验收消息 |
| `004_auth.sql` | `app_user` / `app_session` / `app_message`、`owner_user_id`；登录、我的分工、按人消息、验收/退回 |

要点：

- 所有表开启 RLS，不建 permissive policy；访问只经 `SECURITY DEFINER` RPC。
- `app_user` 是唯一登录名单；学号唯一。
- `app_message.type` 限定 `upload` / `rejected` / `accepted`。
- `update_my_task_note` 与 `ai_chat` 目前只在本地 Node 后端实现，004 迁移尚未包含对应 RPC；启用 Supabase 数据源前需要补 SQL 或 Edge Function。
- 004 的 `login` 返回 `student_id_not_found` / `name_mismatch`，便于定位。

## 5. RPC 协议

本地后端与 Supabase 使用同一路径：`POST /rest/v1/rpc/<函数名>`，JSON body 使用 `p_` 前缀参数。

### 5.1 登录与我的

| RPC | 入参 | 说明 |
| --- | --- | --- |
| `login` | `p_name`, `p_student_id` | 返回 `{ token, user }` |
| `register` | `p_name`, `p_student_id` | 写入名单并返回 `{ token, user }`；错误码 `invalid_name` / `invalid_student_id` / `student_id_exists` |
| `me` | `p_session` | 返回当前用户 |
| `logout` | `p_session` | 删除会话 |
| `list_my_activities` | `p_session` | 我创建或参与的活动 |
| `list_my_tasks` | `p_session` | 姓名匹配到我的分工 |
| `get_my_task` | `p_session`, `p_task` | 我的分工详情 + 材料 |
| `submit_my_field` | `p_session`, `p_task`, `p_field`, `p_value_text`, `p_file_url` | 文本提交 |
| `add_my_attachment` | `p_session`, `p_task`, `p_name`, `p_mime`, `p_size`, `p_data_url` | 上传材料 |
| `remove_my_attachment` | `p_session`, `p_task`, `p_attachment` | 删除自己的材料 |
| `update_my_task_note` | `p_session`, `p_task`, `p_note` | 保存提交说明，≤500 字，空字符串表示清除 |
| `list_messages` | `p_session` | 我的消息 |
| `mark_messages_read` | `p_session` | 全部标已读 |
| `ai_chat` | `p_session`, `p_message`, `p_history` | 读取本人分工/活动并对话；返回 `{ reply, configured, fallback }` |

### 5.2 总负责人

| RPC | 入参 | 说明 |
| --- | --- | --- |
| `create_activity_as_user` | `p_session`, `p_title`, `p_kind`, `p_starts_at`, `p_ends_at`, `p_note`, `p_departments` | 创建者写入 `owner_user_id` |
| `get_activity_as_user` | `p_session`, `p_id` | 活动 + 部门 + 分工 + 材料 + 进度 |
| `update_activity_as_user` | `p_session`, `p_activity`, `p_patch` | 改名/改期/部门增删改 |
| `delete_activity_as_user` | `p_session`, `p_activity` | 级联删除分工、附件文件、消息 |
| `upsert_task_as_user` | `p_session`, `p_task` | 新增/修改分工 |
| `delete_task_as_user` | `p_session`, `p_task` | 删除分工 |
| `accept_task_as_user` | `p_session`, `p_task` | 验收通过（活动由分工反查） |
| `reject_task_as_user` | `p_session`, `p_task`, `p_note` | 退回并写原因 |

### 5.3 历史接口（保留兼容）

`issue_task_token` / `get_task_by_token` / `submit_field` / `add_task_attachment` / `remove_task_attachment` / `list_owner_activities` / `list_owner_messages` 仍可用，但当前 UI 不再签发提交链接。

## 6. 文件上传

- 前端把文件读成 dataURL，限制单文件 1.5MB、每条分工 3 个，超限在提交前提示。
- 请求体上限 8MB；后端按 MIME/扩展名白名单落盘，文件名使用随机 UUID。
- 文件存 `backend/data/uploads/`，通过 `/uploads/<file>` 访问；删除分工或活动时同步删除文件。
- Supabase 版本使用 `task_attachment` 表；当前未配置对象存储，建议仅在本地 Node 版本演示附件。

## 7. 消息与状态

| 动作 | 数据变化 | 消息 |
| --- | --- | --- |
| 参与者上传 | `task.status: open → submitted`；清空 `reviewNote` | 给总负责人写 `upload`（同任务未读只保留一条） |
| 总负责人退回 | `task.status → open`；写 `reviewNote` / `reviewedAt` | 给每位负责人写 `rejected`，正文为原因 |
| 总负责人验收 | `task.status → done`；清空 `reviewNote` | 给每位负责人写 `accepted` |
| 参与者重传 | 清空 `reviewNote` | 更新/新增负责人 `upload` 提醒 |

## 8. 部署形态

### 8.1 本机 / 同一 Wi-Fi

```
浏览器 --HTTP--> Node :8787
                  ├─ /             frontend/index.html
                  ├─ /uploads/*   附件
                  ├─ /health      健康检查
                  └─ /rest/v1/rpc/*  RPC
```

- 一体化运行：`node paihuo-standalone.mjs`，前端 HTML、后端 RPC 与默认名单都在一个文件内；首次运行生成 `paihuo-data/`，之后以该目录中的数据为准。
- 监听 `0.0.0.0:8787`；手机同一 Wi-Fi 访问电脑局域网 IP。
- 当前网络为运营商 CGNAT（WAN `10.24.30.12`），外网直连、Cloudflare、Tailscale、Supabase 均不可用；不要承诺跨 Wi-Fi。
- 已删除 `port-forward.mjs`（UPnP 在本网络无效）。

### 8.2 Docker

```bash
docker build -t paihuo .
docker run -p 8080:8080 -v paihuo-data:/data paihuo
```

`DATA_DIR=/data`；镜像会把根目录 `可登录名单.csv` 复制到 `/app/可登录名单.csv`。如需外部维护，用 `-e USERS_FILE=/data/可登录名单.csv` 指向挂载文件。

### 8.3 纯静态

`frontend/index.html` 可直接打开，但此时是 localStorage 本地演示模式，没有后端名单与会话校验；AI 小助手在该模式下只做本地任务分析。

### 8.4 TRAE 公网（FunctionWeb）

公网地址：`https://37opw8fqyvttcyqv9h2.traesite.cn`（所有人可见）。

- 部署源为 `paihuo-standalone.mjs`，部署时复制为 `server.mjs`；`build.sh` 产出 `dist/`，`run.sh` 在前台执行 `node server.mjs`。
- 运行时配置：端口 `8000`、`DATA_DIR=/tmp/paihuo-data`，并注入 `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL`（DeepSeek）。
- 运行时数据（`db.json`、上传附件、名单）位于容器临时目录，实例重启或重新部署即重置；演示前需重新建数据。
- Key 只存在于运行环境，前端构建产物与仓库文件中都没有明文 Key；能登录 TRAE 项目或查看部署配置的人可以看到该环境变量。

## 9. 环境变量

| 变量 | 作用 |
| --- | --- |
| `PORT` | 后端端口，默认 8787 |
| `DATA_DIR` | 数据目录，默认 `backend/data` |
| `USERS_FILE` | 名单文件路径，默认 `<仓库根>/可登录名单.csv` |
| `USERS_DIR` | 可选名单文件夹，默认 `<DATA_DIR>/allowed-users`；仅当 `USERS_FILE` 不存在时读取 |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | 启用 Supabase 数据源（当前未配置） |
| `AI_API_KEY` | 模型 API Key；只放后端，禁止写入前端 |
| `AI_BASE_URL` | OpenAI 兼容接口地址，默认 `https://api.openai.com/v1` |
| `AI_MODEL` | 模型名，默认 `gpt-4o-mini` |

AI 请求发往 `<AI_BASE_URL>/chat/completions`。后端会附带当前用户的分工、提交项、退回原因和本人负责活动的统计；不会读取其他人的数据。未配置 Key 或模型调用失败时，返回结构化本地分析，`fallback=true`。

当前部署使用 DeepSeek：`AI_BASE_URL=https://api.deepseek.com/v1`、`AI_MODEL=deepseek-chat`，Key 只存在于 TRAE 部署运行环境与本地环境变量中，前端构建产物不含任何 Key。

## 10. 错误处理

| 场景 | 错误码 / 表现 |
| --- | --- |
| 名单无此学号 | `student_id_not_found` → 「学号不在可使用名单中」 |
| 姓名不匹配 | `name_mismatch` → 「姓名与学号不匹配」 |
| 未登录 / 会话过期 | 401 `unauthorized` → 自动回登录页 |
| 非负责人操作 | `forbidden` |
| 非本人分工 | `forbidden` / 「这项分工不属于你」 |
| 文件超限 | 前端拦截；后端 `file_too_large` |
| 文件类型不支持 | `file_type_not_allowed` |
| 后端未启动 | 登录页提示连不上后端 |

## 11. 验收清单

1. `frontend` 执行 `npm run typecheck` 无错误。
2. `npm run build` 生成单文件，后端页面无缓存旧版。
3. 名单账号能登录；错误姓名/学号有具体提示；注册新账号后自动登录，重启后端仍可登录。
4. 负责人建活动后，活动出现在自己首页；参与者账号首页出现「我的分工」。
5. 参与者上传 → 负责人消息角标变化 → 退回 → 参与者看到原因 → 重传 → 验收通过。
6. 未登录窗口打开 `/share?d=...` 只读，无按钮。
7. 首页 AI 小助手能读到本人分工；未配置 Key 时返回本地分析，配置后返回模型回答。
8. 线上 `https://37opw8fqyvttcyqv9h2.traesite.cn` 能登录，AI 小助手返回 `configured=true, fallback=false`。
9. 参与者能保存提交说明（≤500 字），总负责人验收弹窗中可见；清空说明后不再显示。
9. 删除测试活动后，`db.json` 无残留分工/附件/消息，`uploads` 无孤儿文件。

## 12. 已知限制

- 本机默认仅同一局域网可跨设备；公网已通过 TRAE FunctionWeb 提供，但运行时数据在临时目录，实例重启或重新部署会重置。
- AI 小助手已接入 DeepSeek；未配置 Key 或模型失败时只有本地任务分析。`/a/:id/ai` 仍是手工分工页。
- 无邮件、导出、催办、模板。
- 附件全部落本机磁盘，未接对象存储；Docker 需挂载持久卷。
- 单文件 1.5MB 限制来自 localStorage 演示兼容与请求体控制，不是浏览器上限。
