# 计划：agents.md + 代码骨架

## 目标

新建两类文件，不改动现有 4 份文档，不装依赖、不跑构建。

1. `agents.md`（根目录，小写，约 120 行 / 12 章）— AI 代理约定
2. 前端与 Supabase 代码骨架 — 让 03 文档的规划目录真正存在

## 现状

- 根目录只有 `01-参赛方案.md`(5212B)、`02-需求文档-PRD-v1.0.md`(10322B)、`03-开发文档-TDD-v1.0.md`(12540B)、`04-UI设计文档.md`(16072B)
- 无 package.json / src / supabase / agents.md
- 实测：node v24 可用；npm 不在 PATH（`C:\node_modules\npm\bin\npm-cli.js`）；npmjs 源超时、npmmirror 可用；supabase CLI 未装

## 新增文件

**agents.md**（12 章）：项目概览 / 当前阶段 / 目录结构 / 技术栈与架构边界（8 条不可协商）/ 兼容性与质量矩阵 / 代码组织 / 数据模型与进度口径 / 运行与验证（含 npm 全路径）/ 设计与文案 / 无障碍 / 边界与禁止事项 / 文档索引。细节表只给源文档章节号。

**前端骨架**
- 配置：`package.json`、`.npmrc`(npmmirror)、`.gitignore`、`.env.example`、`index.html`、`vite.config.ts`(es2018 + 无 sourcemap)、`tsconfig.json`、`tsconfig.node.json`、`tailwind.config.js`、`postcss.config.js`
- `src/main.tsx`、`src/app/{router,layout}.tsx`（9 条路由）
- `src/pages/` 9 页（三态占位）
- `src/components/` 5 个业务组件 + `ui/` 4 个基础组件
- `src/lib/`：`supabase.ts`、`rpc.ts`(12 个 RPC 类型封装)、`tokens.ts`、`ai.ts`、`format.ts`
- `src/hooks/` 3 个、`src/styles/{tokens,globals}.css`（11 个 OKLCH 变量原值）、`src/vite-env.d.ts`

**Supabase 骨架**
- `supabase/migrations/001_init.sql`：8 表 + 索引 + 统一开 RLS（不建 policy）+ `task_progress` / `get_activity`
- `supabase/seed.sql`：1 活动 / 5 部门 / 12 任务 / 6 提交 / 3 未认领 / 2 逾期
- `supabase/functions/{ai-split,ai-nudge}/index.ts` + `_shared/schema.ts`
- `docs/evidence/.gitkeep`

## 不做

不装依赖、不跑 tsc/build、不初始化 git、不装 supabase CLI、不改 4 份文档、不加 ESLint/测试框架、不写真实密钥。

## 验证（只读）

1. 上列文件与目录全部存在
2. agents.md 行数 100–140、12 章编号连续、引用的 § 章节号真实存在
3. `router.tsx` 路由 9 条；`rpc.ts` 导出 12 个函数（名称对齐 03 §5）
4. `001_init.sql`：8 处 create table、8 处 enable row level security、无 create policy
5. `seed.sql` 数量 1/5/12/6/3/2
6. `package.json` / `tsconfig.json` 可被 ConvertFrom-Json 解析
7. tokens.css 11 个变量与 04 §2 一致
8. 无真实密钥；4 份文档字节数未变
9. 最终回复中如实说明 tsc/build 未执行
