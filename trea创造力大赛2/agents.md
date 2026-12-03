# agents.md

本文件是 AI 编码代理进入本仓库时的统一约定。改动任何代码前先读本文件，再按需查阅 4 份规格文档。

## 一、项目概览

- 产品：**派活** — 校园活动的分工与交付工具。
- 赛事：TRAE AI 创造力大赛 · **校园生活**赛道。
- 核心闭环：建活动 → 活动分工 → 参与者免登录提交 → 查看进度 → 归档。
- 它**不是表单工具**。现有工具把「收集」当终点，我们把「分工」当起点。
- 三条不可替代点：任务自带提交项 / 认领率（哪几项还没人接）/ 卡点定位（卡在谁那）。

## 二、当前阶段

- 4 份规格文档已定稿。前端已按设计稿完成 9 个页面，数据层当前是 localStorage 实现（`DataSource` 接口可整体替换）。
- `backend/` 下的 DDL、RPC 与 Edge Function 作为后端蓝图保留，尚未接入；接入时只新增一个 `DataSource` 实现，页面不改。
- 建模已冻结：`activity → department → task → task_field / task_submission`，不再回退通用表单引擎。
- P0 范围：建活动、活动分工、参与者提交、进度查看与归档。P1（公开报名收集、甘特图、多组织者、邮件短信）本阶段不做。
- 每天 1–2 小时的现实节奏下，宁可压功能，不要压测试时间。

## 三、目录结构约定

```text
agents.md                    本文件
01-参赛方案.md ... 04-UI设计文档.md   规格文档，只读，不得删改或移动
frontend/                    前端工程（唯一运行载体）
├─ index.html                构建产物：单文件，双击即用，禁止手改
├─ app/index.html            Vite 源码入口（开发期入口，构建后复制为 frontend/index.html）
├─ scripts/package.mjs       构建后把单文件产物写入 frontend/index.html
├─ package.json              前端依赖与 npm 脚本
├─ vite.config.ts            base './' + 单文件内联 + 开发入口重定向
├─ tsconfig.json             TS 严格模式与 @ 别名
└─ src/
   ├─ app/router.tsx         10 条路由
   ├─ app/layout.tsx         移动优先容器
   ├─ pages/                 Home / NewActivity / JoinActivity / ActivityDetail / EditActivity / SharedActivity / AiConfirm / Join / Archive
   ├─ components/            ProgressRing / ActivityView
   ├─ lib/                   dataTypes / dataSource / localDataSource / format / newDraft / share
   ├─ hooks/                 useDataSource
   └─ styles/                design.css（设计稿原样落地，唯一样式来源）/ globals.css
backend/                     后端蓝图（Supabase，尚未接入）
├─ migrations/001_init.sql   8 表 + RLS + 12 个 RPC
├─ functions/                ai-split / ai-nudge / _shared
└─ seed.sql                  演示种子数据
```

- 不新增与该结构无关的顶层文件；不删除、不重写 4 份规格文档。

## 四、技术栈与架构边界

### 4.1 必选栈

| 层 | 选择 |
| --- | --- |
| 前端 | React 18 + TypeScript + Vite |
| 样式 | 纯 CSS（`src/styles/design.css`，OKLCH 变量），不使用 Tailwind |
| 数据 | TanStack Query + `DataSource` 接口（当前实现：localStorage） |
| 表单 | 受控 React state |
| 后端 | Supabase（蓝图保留，当前未接入） |
| 部署 | 纯静态托管，单文件 HTML |

### 4.2 鉴权与数据访问

- 三角色三凭据：组织者 `owner_token`（存 localStorage）、参与者 `task_token`（绑定单个 task）、参与者活动链接 `/share` 只读。
- **前端不直连表**：所有读写经 `SECURITY DEFINER` RPC，RPC 内部自行校验 token。
- token 由服务端 `encode(gen_random_bytes(24), 'base64url')` 生成，前端只存不猜；重新签发时旧值置空。
- 角色：总负责人按本机 `ownerToken` 判定，只有匹配才能改名、删除、分工、催办；参与者通过活动链接只读查看，可把活动添加到本机列表，但不能修改活动。

### 4.3 不可协商的边界

1. 不使用 Supabase Auth，不做注册 / 登录 / 找回密码。
2. 前端禁止直接查表，一律经 `src/lib/dataSource.ts` 接口（当前由 `localDataSource.ts` 实现）。
3. 所有表开启 row level security 且**不建任何 permissive policy**，不给 `anon` 角色表权限。
4. AI Key 只存 Edge Function 环境变量，前端代码与构建产物中不得出现。
5. 纯静态部署，部署平台不运行 Node 进程。
6. 单文件上传 ≤ 10MB。
7. 建表顺序固定：`pgcrypto` → 8 张表 → 索引 → 统一开 RLS。
8. 不引入其他后端、鉴权方案或表单库；提交项挂任务，不挂活动。

## 五、兼容性与质量矩阵

| 项 | 要求 |
| --- | --- |
| 浏览器 | iOS Safari 16+ / 微信内置（iOS+安卓）/ 安卓 Chrome / 桌面 Chrome |
| 视口 | 375 主视口；768 两列；1080 container 左对齐 |
| 性能 | 首屏 < 1.5s（4G）、JS < 200KB gzip、单页请求 ≤ 5 |
| 数据量 | 超 50 条分页，每页 20 |

- 降级：AI 超时 → 模板；数据库不可达 → 缓存快照 + 「数据可能不是最新」；token 失效 → 清 token 回首页；文件超限 → 提交前拦截。
- 质量门禁（提交前全绿）：无运行时错误；无第三方网络请求；重现租户下 375/768/1080 无横向滚动；对比度 ≥4.5:1；触控区 ≥44×44；弱网与断网可走通黄金路径。

## 六、代码组织约定

- `src/lib/dataSource.ts` 是全部读写方法的**唯一接口**，入参出参类型集中在 `dataTypes.ts`，其他模块不得重复声明。
- 单向数据流：用户事件 → 调用 mutation → Query 缓存失效 → 重新查询渲染。
- 服务端状态全部交给 TanStack Query，组件不另存副本；表单用受控 state。
- 每个页面必须实现 loading / empty / error 三态；空状态是「一行字 + 一个按钮」，无插画。
- AI 调用暂未接入；当前无任何外发请求。

## 七、数据模型与进度口径

| 表 | 职责 |
| --- | --- |
| `activity` | 活动主表，含 `owner_token`、`status` |
| `department` | 部门，按 `sort` 排序 |
| `task` | 分工最小单位，含 `assignee_name`、`due_at`、`task_token`、`seq` |
| `task_field` | 该任务要交什么（1:N 挂 task） |
| `task_submission` | 参与者交了什么 |
| `activity_template` | 模板复用 |
| `activity_event` | 审计与可观测 |
| `ai_invocation` | AI 可验证性证据 |

进度口径（唯一答案，不得另立）：

| 概念 | 定义 |
| --- | --- |
| 任务完成 | 该任务下所有 active `task_field` 都有 `status='approved'` 的提交 |
| 部分提交 | 至少 1 项已交未齐，显示 `2/3` |
| 未认领 | `assignee_name IS NULL` |
| 逾期 | `due_at < now()` 且未完成 |
| 整体进度 | 已完成任务数 /（总任务数 − 已取消任务数） |

## 八、运行与验证

> 本机 npm 不在 PATH，官方源不可达；`.npmrc` 已固定 `registry.npmmirror.com`。

| 动作 | 命令 | 通过标准 |
| --- | --- | --- |
| 装依赖 | `& "C:\node.exe" "C:\node_modules\npm\bin\npm-cli.js" --prefix frontend install` | 退出码 0 |
| 开发 | 同上 `--prefix frontend run dev` | 首页可打开 |
| 类型检查 | 同上 `--prefix frontend run typecheck` | 无错误 |
| 构建 | 同上 `--prefix frontend run build` | 生成单文件 `frontend/index.html`，无 sourcemap |
| 双击预览 | 直接打开 `frontend/index.html` | JS/CSS 已内联，无需服务器；路由为 hash 形式 |
| 开发入口 | `http://localhost:5173/` | 自动跳转 `/app/index.html`（`frontend/index.html` 是构建产物，勿手改） |
| 数据库 | 按 `backend/migrations/001_init.sql` 执行（需先安装 Supabase CLI） | 后端接入后执行，8 表齐全 |
| 本地数据 | 浏览器 localStorage 键 `paihuo:db:v4` | 清空该键即回到空库 |

部署前逐条打勾：`frontend/dist/` 无 sourcemap → `frontend/index.html` 双击可用、无外链 → **站点可见性手动切公开** → 手机 4G 冷启动 <3s → 微信内可打开并提交 → `robots.txt` 不屏蔽抓取。

## 九、设计与文案规范

- 色彩：OKLCH 暖调中性，禁纯白纯黑、禁 rgba 叠色、一律实色；accent（墨蓝）全站 ≤10%。
- 字体：不引 webfont，用 `PingFang SC, HarmonyOS Sans, Noto Sans SC, system-ui`；mono 只用于任务编号 `#A-01`；数字 `tabular-nums`。
- 层次：无阴影，用 1px hairline + 间距建立；任务列表是线不是卡片，禁止卡片嵌套。
- 动效：只允许状态色条展开（120ms）与进度条宽度过渡（280ms），统一 `cubic-bezier(0.16,1,0.3,1)`，禁弹跳。
- 文案：零感叹号；不出现「智能 / 一键 / 赋能 / 轻松 / 高效」；CTA = 动词 + 对象。
- 12 条 Don'ts 与 AI Slop 10 问见 `04-UI设计文档.md` 第 11 层与第 11 节，交付前逐条自查。

## 十、无障碍

对比度 ≥4.5:1；正文 15px 起；触控区 ≥44×44；焦点环 2px accent、`outline-offset: 2px`，不用 `outline:none`；任务行为 `li`、列表 `ul`、按钮用 `button`；尊重 `prefers-reduced-motion`；表单错误显示在字段下方，不弹全局 toast。

## 十一、边界与禁止事项

- 不做：登录注册、公开报名收集、甘特图、多组织者协作、邮件短信提醒、多租户。
- 不记录与展示参与者敏感信息；不引入外部字体、CDN、图片与图标库（图标用内联 1.5px 线性 SVG）。
- 不引入第二个后端或第二套鉴权；不引入第三方表单引擎。
- 不声称实现了尚未实现的功能；证据缺失时只能标注为自测。
- 任何密钥、token 禁止进入前端代码、构建产物与仓库，一律走环境变量。
- 每完成一个模块即留证据（截图 + Session ID 自行保管）；不在截止日当天部署。

## 十二、文档索引

| 文档 | 权威范围 |
| --- | --- |
| `01-参赛方案.md` | 赛事规则、评分拆解、竞争格局、排期、红线 |
| `02-需求文档-PRD-v1.0.md` | 产品定义、建模决策、8 表、P0 功能、AI 契约、逆向流程 |
| `03-开发文档-TDD-v1.0.md` | 技术栈、DDL、12 个 RPC、Edge Function、部署、验收 |
| `04-UI设计文档.md` | 11 层 token、组件规格、9 屏、状态矩阵、文案表 |

冲突时裁决顺序：**03 技术 > 02 业务 > 04 视觉 > 01 动机**；改动实现后必须回改对应文档，保持文档与代码同步。
