# 计划：初始化 agents.md 与项目骨架

## 一、目标

在 `c:\Users\20969\Desktop\2026study\trea创造力大赛2` 根目录完成两件事：

1. 新建小写 `agents.md`：约 120 行、12 章，作为本仓库 AI 代理的统一约定。
2. 新建前端（Vite + React 18 + TS）与 Supabase 代码骨架，使 03 文档中的规划目录真实存在、可评审。

本计划**不执行** `npm install`，**不运行** `tsc` / `vite build`，不初始化 git，不安装 supabase CLI。骨架以「文件齐全、配置正确、后续装依赖即可用」为标准。

## 二、现状（已核实）

根目录现有 4 份文档与 1 份旧计划稿：

| 文件 | 字节 |
|---|---|
| `01-参赛方案.md` | 5,212 |
| `02-需求文档-PRD-v1.0.md` | 10,322 |
| `03-开发文档-TDD-v1.0.md` | 12,540 |
| `04-UI设计文档.md` | 16,072 |
| `.trae/documents/initialize-agents-md.md` | 旧计划稿 |

`package.json`、`src/`、`supabase/`、`agents.md`、`.git` **均不存在**。

工具链实测（仅记录，不在本计划内使用）：node v24.15.0 可用；npm 不在 PATH，实际路径 `C:\node_modules\npm\bin\npm-cli.js`（11.12.1）；npm 官方源超时不可达，npmmirror 可用；supabase CLI 未安装。

约束来源：技术栈与目录树 03 §1、§3；DDL 与 RPC 03 §4、§5；鉴权 03 §2；进度口径 02 §2.2；视觉 token 04 §2；性能预算 02 §8；构建目标 ES2018 01 §八。

## 三、要改的文件（逐项）

### 3.1 `agents.md`（新建，根目录，小写）

12 章，每章内容与指向：

| 章 | 写什么 | 指向 |
|---|---|---|
| 一 项目概览 | 「派活」是校园活动分工工具而非表单工具；核心闭环；任务自带提交项 / 认领率 / 卡点定位 | 01 §四、02 §1 |
| 二 当前阶段 | 4 份文档已定稿、骨架已建；P0 必做、P1 不做；建模冻结 | 01 §五、02 §4 |
| 三 目录结构 | 与 3.2 / 3.3 一致的结构树；不新增无关顶层文件；不删改 4 份文档 | — |
| 四 技术栈与架构边界 | 必选栈表；owner_token / task_token / 访客三态；前端不直连表；8 条不可协商边界 | 03 §1、§2 |
| 五 兼容性与质量矩阵 | 视口与浏览器矩阵、性能预算（首屏 <1.5s、JS <200KB gzip、单页 ≤5 请求）、降级矩阵、质量门禁 7 条 | 02 §8、03 §9 |
| 六 代码组织 | `src/lib/rpc.ts` 为 12 个 RPC 唯一类型化入口；单向数据流；token 只存 localStorage；页面必须有 loading/empty/error 三态 | 03 §3 |
| 七 数据模型与进度口径 | 8 表职责表；`task_field` 1:N 挂任务；完成/部分/未认领/逾期/整体 五条定义；建表顺序 | 02 §2.2、§3、03 §4 |
| 八 运行与验证 | npm 全路径调用方式、`dev` / `build` / `typecheck` 脚本、`.npmrc` 已固定 npmmirror、supabase CLI 待安装 | 03 §13 |
| 九 设计与文案 | 色彩 / 字体 / 间距 / radius / 无阴影 / 动效 六条铁律摘要；文案禁用词；12 条 Don'ts 与 AI Slop 10 问只给章节号 | 04 §2、§7、§11 |
| 十 无障碍 | 对比度 ≥4.5:1、点击区 ≥44×44、焦点环、语义化、reduced-motion、错误字段级显示 | 04 §8 |
| 十一 边界与禁止事项 | 不做 P1 四项；不做登录注册；不引第二后端、表单库、外部字体；AI Key 不进前端与产物；不声称未实现；不在截止日部署；逐模块归档 evidence | 01 §七、02 §1.2、§9 |
| 十二 文档索引 | 4 份文档权威范围 + 冲突裁决 03 > 02 > 04 > 01 + 改动须回改文档 | — |

### 3.2 前端骨架（新建）

| 文件 | 关键内容 |
|---|---|
| `package.json` | 运行依赖 react 18.3.1、react-dom、react-router-dom 6、@tanstack/react-query 5、react-hook-form 7、zod 3、@supabase/supabase-js 2；开发依赖 vite 5、@vitejs/plugin-react、typescript 5、tailwindcss 3.4.17、postcss、autoprefixer、@types/react、@types/react-dom；脚本 `dev` / `build`(`tsc --noEmit && vite build`) / `preview` / `typecheck` |
| `.npmrc` | `registry=https://registry.npmmirror.com` |
| `.gitignore` | `node_modules`、`dist`、`.env`、`.env.local`、`supabase/.temp` |
| `.env.example` | `VITE_SUPABASE_URL=`、`VITE_SUPABASE_ANON_KEY=`（空占位） |
| `index.html` | `lang="zh-CN"`、`#root`、title「派活」、无外部字体与 CDN |
| `vite.config.ts` | react 插件；`build.target='es2018'`；`build.sourcemap=false` |
| `tsconfig.json` / `tsconfig.node.json` | `strict`、`moduleResolution: bundler`、`paths @/* -> src/*` |
| `tailwind.config.js` | content 扫 `index.html` 与 `src/**/*.{ts,tsx}`；colors 全部映射 `var(--*)` |
| `postcss.config.js` | tailwindcss + autoprefixer |
| `src/main.tsx` | QueryClientProvider + RouterProvider，导入 `styles/globals.css` |
| `src/app/router.tsx` | 9 条路由：`/`、`/new`、`/a/:id`、`/a/:id/tasks`、`/a/:id/ai`、`/t/:token`、`/a/:id/export`、`/demo`、`/a/:id/archive` |
| `src/app/layout.tsx` | 375 主视口、桌面 1080 左对齐容器 |
| `src/pages/*.tsx`（9 个） | Home / NewActivity / Board / TaskList / AiConfirm / Join / Export / Demo / Archive；各含标题与 loading/empty/error 三态占位；Join 另含「核对中 / 失效 / 无提交项」 |
| `src/components/ui/{Button,Input,Chip,Header}.tsx` | 44px 高、radius 10、无阴影、非胶囊的 className 骨架 |
| `src/components/{TaskRow,StatusBar,ProgressRing,SlipBar,ArchiveStamp}.tsx` | 结构与 props 类型 |
| `src/lib/supabase.ts` | 由 `import.meta.env` 建 client，缺变量时抛可读错误 |
| `src/lib/rpc.ts` | 12 个 RPC 的类型化封装，入参出参类型集中在此 |
| `src/lib/tokens.ts` | localStorage 读写 owner/task token，含容错 |
| `src/lib/ai.ts` | `ai-split` / `ai-nudge` 调用签名、8s 超时、模板降级 |
| `src/lib/format.ts` | 日期、`done/total`、状态色映射 |
| `src/hooks/{useActivity,useTask,useSubmit}.ts` | TanStack Query 包装，未接后端时 idle |
| `src/styles/tokens.css` | 04 §2 第 2 层的 11 个 CSS 变量，OKLCH 原值不转 HEX |
| `src/styles/globals.css` | Tailwind 三指令 + 引入 tokens.css + 字体栈 |
| `src/vite-env.d.ts` | `ImportMetaEnv` 两变量类型 |

### 3.3 Supabase 骨架（新建）

| 文件 | 关键内容 |
|---|---|
| `supabase/migrations/001_init.sql` | `pgcrypto` → activity / department / task / task_field / task_submission / activity_template / activity_event / ai_invocation → 索引 → 统一 `enable row level security`（不建任何 policy）→ `task_progress()` → `get_activity()`；其余 10 个 RPC 以带 token 校验的函数骨架落位 |
| `supabase/seed.sql` | 1 活动 / 5 部门 / 12 任务 / 6 条已提交 / 3 项未认领 / 2 项逾期 |
| `supabase/functions/ai-split/index.ts` | Deno 入口；`AI_API_KEY` / `AI_BASE_URL` 环境变量；zod 严格校验；8s `AbortController`；失败返回 `{ok:false,reason}` |
| `supabase/functions/ai-nudge/index.ts` | 服务端自查待交清单，不信任前端；失败回退本地模板 |
| `supabase/functions/_shared/schema.ts` | 两个函数共用的 zod schema 与类型 |
| `docs/evidence/.gitkeep` | 证据归档目录占位（03 §3） |

### 3.4 明确不做

不装依赖、不跑构建、不初始化 git、不装 supabase CLI、不改 4 份文档、不移动文档到 `docs/`、不加 ESLint/Prettier/测试框架、不写真实密钥、不实现业务逻辑与视觉细节。

## 四、决策

| # | 决策 | 理由 |
|---|---|---|
| 1 | 文件名小写 `agents.md` 置根目录 | 用户确认，且与前作仓库一致 |
| 2 | 约 120 行、12 章、中度密度 | 用户确认 |
| 3 | 同期交付代码骨架 | 用户确认「还要包含代码骨架」 |
| 4 | 只落文件，不装依赖不跑构建 | 用户确认 |
| 5 | `.npmrc` 固定 npmmirror；agents.md 记录 npm 全路径 | npmjs 实测超时、npm 不在 PATH |
| 6 | Tailwind 固定 3.4.17 | TDD 依据 `tailwind.config.js` + tokens.css，v4 配置模型不同 |
| 7 | `build.target='es2018'`、`sourcemap=false` | 微信白屏风险（01 §八）+ 上线检查单（03 §7.1） |
| 8 | 页面仅三态占位 | 不臆造文档未定的交互 |
| 9 | 4 份文档保留根目录 | 与仓库实际一致，零风险 |
| 10 | 中文撰写 | 与现有文档一致 |

## 五、验证（全部只读）

1. 3.1 / 3.2 / 3.3 列出的文件与目录全部存在。
2. `agents.md` 行数 100–140、12 个二级标题编号连续、文中每个 `§` 章节号在源文档中真实存在。
3. `src/app/router.tsx` 路由恰好 9 条，与 04 §4 清单逐条对应。
4. `src/lib/rpc.ts` 导出 12 个函数，名称与 03 §5 逐字一致。
5. `001_init.sql` 含 8 处 `create table`、8 处 `enable row level security`、`task_progress` 与 `get_activity` 两个函数体，且全文无 `create policy`。
6. `seed.sql`：`task` 12 行、`task_submission` 6 行、`assignee_name` 为 NULL 3 行、逾期 2 行。
7. `package.json` 与 `tsconfig.json` 可被 `ConvertFrom-Json` 解析；`vite.config.ts` 含 `es2018` 与 `sourcemap: false`。
8. `src/styles/tokens.css` 的 11 个变量名与 04 §2 一致，OKLCH 值为原值。
9. 全仓库 grep `eyJ`、真实 `supabase.co` 地址、非空 `AI_API_KEY=`，仅命中空占位与 `Deno.env.get`。
10. 4 份文档字节数保持 5212 / 10322 / 12540 / 16072。
11. 因未装依赖，`npm run typecheck` 与 `npm run build` 不执行；在最终回复中如实说明并给出一条后续安装命令。
