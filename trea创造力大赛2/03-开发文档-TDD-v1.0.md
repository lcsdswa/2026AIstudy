# 开发文档 TDD · 派活 v1.0

> 技术设计与实现规格
> 2026-12-02 · 对应《02-需求文档-PRD-v1.0》

---

## 1. 技术栈定稿

| 层 | 选型 | 理由 |
|---|---|---|
| 前端 | React 18 + TypeScript + Vite | TS 让 AI 生成代码质量上一个台阶，编译期挡掉一批低级错误 |
| 样式 | Tailwind CSS | 与《04-UI设计文档》的 token 一一对应，改一处不散架 |
| 数据 | TanStack Query | 缓存 + 重试 + 乐观更新，省手写状态 |
| 表单 | react-hook-form + zod | 与服务端共用 schema，校验只写一遍 |
| 后端 | Supabase（Postgres + Storage + Edge Function） | 免运维、免费额度够、浏览器直连不占部署资源 |
| 部署 | 纯静态托管（Vercel / TRAE 部署） | 无 Node 进程，规避部署平台限制 |

**明确不做**：不用 Supabase Auth。省掉注册 / 登录 / 找回密码约 3 天，且微信内置浏览器天然兼容免登录方案。

> 部署形态的关键前提：TRAE 一键部署只支持静态网页或无数据库的 Node 单进程。Supabase 是浏览器直连的外部 HTTPS 服务，不占部署平台资源，所以纯静态站即可——这个形态必须在文档里写死，避免后期误判。

## 2. 鉴权模型

| 角色 | 凭据 | 权限 |
|---|---|---|
| 组织者 | `owner_token`（32 位随机，存 localStorage） | 该活动全部读写 |
| 参与者 | `task_token`（绑定单个 task） | 只能读写自己那个 task 的提交 |
| 访客 | 无 | 只能读 `/demo` |

全部走 `SECURITY DEFINER` RPC，RLS 默认拒绝。前端不直连表——否则 token 一旦泄露就是全表越权。

**token 生成**：`encode(gen_random_bytes(24), 'base64url')`，服务端生成，前端只存不猜。

**泄露处理**：`issue_task_token` 重新签发时旧值置空，旧链接立即失效。

## 3. 目录结构

```
src/
├─ app/            路由与布局
│  ├─ router.tsx
│  └─ layout.tsx
├─ pages/
│  ├─ Home.tsx          /
│  ├─ NewActivity.tsx   /new
│  ├─ Board.tsx         /a/:id
│  ├─ TaskList.tsx      /a/:id/tasks
│  ├─ AiConfirm.tsx     /a/:id/ai
│  ├─ Join.tsx          /t/:token
│  ├─ Export.tsx        /a/:id/export
│  ├─ Demo.tsx          /demo
│  └─ Archive.tsx       /a/:id/archive
├─ components/
│  ├─ TaskRow.tsx
│  ├─ StatusBar.tsx
│  ├─ ProgressRing.tsx
│  ├─ SlipBar.tsx
│  ├─ ArchiveStamp.tsx
│  └─ ui/           button / chip / input / header
├─ lib/
│  ├─ supabase.ts
│  ├─ rpc.ts        12 个 RPC 的类型化封装
│  ├─ tokens.ts     localStorage 读写
│  ├─ ai.ts         Edge Function 调用 + 降级
│  └─ format.ts     日期、进度、状态色
├─ hooks/
│  ├─ useActivity.ts
│  ├─ useTask.ts
│  └─ useSubmit.ts
└─ styles/
   └─ tokens.css    由 04 文档的 11 层 token 生成

supabase/
├─ migrations/
│  └─ 001_init.sql
├─ functions/
│  ├─ ai-split/index.ts
│  └─ ai-nudge/index.ts
└─ seed.sql

docs/
├─ 01-参赛方案.md
├─ 02-需求文档-PRD-v1.0.md
├─ 03-开发文档-TDD-v1.0.md
├─ 04-UI设计文档.md
└─ evidence/        每模块完成即归档截图 + Session ID
```

## 4. 核心 DDL

```sql
create extension if not exists pgcrypto;

create table activity (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null check (kind in ('gala','contest','recruit','lecture','practice')),
  starts_at timestamptz,
  ends_at timestamptz,
  owner_token text not null unique,
  status text not null default 'active' check (status in ('active','archived')),
  archived_at timestamptz,
  created_at timestamptz default now()
);

create table department (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activity(id) on delete cascade,
  name text not null,
  sort int default 0
);

create table task (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activity(id) on delete cascade,
  department_id uuid references department(id) on delete set null,
  seq int not null,
  title text not null,
  assignee_name text,
  assignee_contact text,
  due_at timestamptz,
  status text not null default 'open'
    check (status in ('open','submitted','done','cancelled')),
  task_token text unique,
  nudge_count int not null default 0,
  created_at timestamptz default now()
);
create index on task (activity_id, department_id, seq);
create unique index on task (activity_id, seq);

create table task_field (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references task(id) on delete cascade,
  label text not null,
  type text not null check (type in ('text','longtext','file','link')),
  required boolean not null default true,
  active boolean not null default true,
  sort int default 0
);

create table task_submission (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references task(id) on delete cascade,
  field_id uuid not null references task_field(id) on delete cascade,
  value_text text,
  file_url text,
  status text not null default 'submitted'
    check (status in ('draft','submitted','approved','rejected')),
  submitted_at timestamptz default now(),
  unique (task_id, field_id)
);

create table activity_template (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null,
  payload jsonb not null,
  created_at timestamptz default now()
);

create table activity_event (
  id bigserial primary key,
  activity_id uuid references activity(id) on delete cascade,
  actor text,
  action text not null,
  payload jsonb,
  created_at timestamptz default now()
);

create table ai_invocation (
  id bigserial primary key,
  activity_id uuid references activity(id) on delete set null,
  prompt text,
  raw_response text,
  ok boolean,
  latency_ms int,
  created_at timestamptz default now()
);
```

**RLS**：所有表 `enable row level security`，且不建任何 permissive policy。访问只经 RPC，RPC 内部自行校验 token。

## 5. RPC 清单（12 个）

| RPC | 入参 | 出参 | 鉴权 |
|---|---|---|---|
| `create_activity` | title, kind, dates | activity + owner_token | 公开 |
| `get_activity` | activity_id, owner_token | activity + departments + tasks + 进度 | owner |
| `list_departments` | activity_id, owner_token | dept[] | owner |
| `upsert_task` | task 字段 | task | owner |
| `delete_task` | task_id | ok | owner |
| `issue_task_token` | task_id | token | owner |
| `get_task_by_token` | task_token | task + fields + 已有提交 | token |
| `submit_field` | task_token, field_id, value | submission | token |
| `save_draft` | task_token, field_id, value | ok | token |
| `nudge_list` | activity_id | 按人聚合的待交清单 | owner |
| `export_rows` | activity_id | 矩阵行 | owner |
| `clone_activity` | activity_id | 新 activity_id | owner |

### 5.1 进度计算的 SQL 口径

```sql
-- 任务完成判定：所有 active 字段都已 approved
create or replace function task_progress(p_task uuid)
returns table (done int, total int) language sql stable as $$
  select
    count(distinct s.field_id) filter (where s.status = 'approved')::int,
    count(f.id)::int
  from task_field f
  left join task_submission s
    on s.field_id = f.id and s.task_id = f.task_id
  where f.task_id = p_task and f.active
$$;
```

看板一次聚合，避免 N+1：

```sql
create or replace function get_activity(p_id uuid, p_owner text)
returns jsonb language plpgsql security definer as $$
declare result jsonb;
begin
  if not exists (select 1 from activity a
                 where a.id = p_id and a.owner_token = p_owner) then
    raise exception 'forbidden';
  end if;

  select jsonb_build_object(
    'activity', to_jsonb(a),
    'departments', (
      select jsonb_agg(to_jsonb(d) order by d.sort) from department d
      where d.activity_id = p_id
    ),
    'tasks', (
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'seq', t.seq, 'title', t.title, 'status', t.status,
        'assignee_name', t.assignee_name, 'due_at', t.due_at,
        'department_id', t.department_id,
        'done', coalesce(p.done,0), 'total', coalesce(p.total,0)
      ) order by t.seq)
      from task t
      left join lateral task_progress(t.id) p on true
      where t.activity_id = p_id and t.status <> 'cancelled'
    )
  ) into result
  from activity a where a.id = p_id;

  return result;
end $$;
```

## 6. Edge Function

### 6.1 `ai-split`

| 项 | 规格 |
|---|---|
| 入 | `{ kind, scale, days, departments[], note }` |
| 出 | `{ ok:true, tasks[] }` 或 `{ ok:false, reason }` |
| 校验 | zod 严格模式，多余字段丢弃，缺字段整条丢弃 |
| 超时 | 8s，服务端 AbortController |
| Key | 仅存 Edge Function 环境变量，**绝不上前端** |

Prompt 骨架：
```
你是校园活动筹备顾问。给定活动信息，拆出 8-12 个可交付任务。
要求：每个任务属于一个部门；标题是动词开头的具体动作（如「联系场地管理科」）；
每个任务给 1-3 个提交项，类型限定 text/longtext/file/link。
只输出 JSON，不要解释。
```

### 6.2 `ai-nudge`

- 入：activity_id + 待交清单（服务端查，不信任前端）
- 出：按人聚合的中文文本，形如
  `@张三 你的『场地申请』还没交，链接：https://...`
- 失败则用本地模板拼接，功能不失效

## 7. 部署形态

```
[浏览器] --HTTPS--> [静态托管: React SPA]
     └----HTTPS----> [Supabase: Postgres / Storage / Edge Function]
```

纯静态 + 外部 BaaS。部署平台只托管 HTML/JS/CSS，不需要 Node 进程。

### 7.1 上线检查单（逐条打勾）

1. 构建产物 `dist/` 无 `sourcemap`
2. 环境变量注入（`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`）
3. **站点可见性手动切公开**——历年最常见的致命失误，否则只有自己可见
4. 手机 4G 实测打开 `/demo`，冷启动 <3s
5. 微信内打开测试分享卡片标题与缩略图
6. `/t/:token` 在微信内可正常提交（文件上传权限）
7. `robots.txt` 不屏蔽分享抓取

## 8. 种子数据规格

1 个活动「文学院 2026 迎新晚会」/ 5 部门（策划、宣传、外联、后勤、节目）/ 12 任务 / 6 条已提交 / 3 项未认领 / 2 项逾期。

目的是让 `/demo` 首屏同时呈现三种状态：已完成、没人接、逾期。缺任何一种，演示就少一个说服点。

## 9. 错误处理约定

| 场景 | 前端表现 |
|---|---|
| RPC 返回 `forbidden` | 清 token，跳首页并提示「链接已失效」 |
| 网络超时 | 保留表单内容，显示「网络不稳，稍后重试」+ 重试按钮 |
| 文件 >10MB | 提交前拦截，提示具体大小 |
| zod 校验失败 | 字段级红字，不弹全局 toast |
| AI 超时 | 降级到模板，不显示技术错误文案 |

## 10. 附录 A · 建表顺序与注意事项

1. `pgcrypto` 扩展必须先建
2. 表创建顺序：activity → department → task → task_field → task_submission → 其余
3. `task` 的 `(activity_id, seq)` 唯一索引用于流水号 `#A-01`，插入时 `seq = max(seq)+1`
4. 全部表建完后统一 `enable row level security`
5. 不要给 `anon` 角色任何直接表权限

## 11. 附录 B · 竞品矩阵

| 产品 | AI 建表 | 追踪谁没交 | 催办 | 任务归属 | 认领率 |
|---|---|---|---|---|---|
| 接龙管家 | ✅ | ✅ | ✅ | ❌ | ❌ |
| 腾讯文档收集表 | ❌ | 部分 | ❌ | ❌ | ❌ |
| 问卷星 | ❌ | ✅ | 部分 | ❌ | ❌ |
| Formbricks（开源） | ❌ | 部分 | ❌ | ❌ | ❌ |
| HeyForm（开源） | ❌ | ❌ | ❌ | ❌ | ❌ |
| **派活** | ✅ | ✅ | ✅ | ✅ | ✅ |

结论：前三列是红海，第四五列是空位。

## 12. 附录 C · 环境变量

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
# 以下仅 Edge Function 环境
AI_API_KEY=
AI_BASE_URL=
```

## 13. 附录 D · 分阶段验收

| 阶段 | 验收命令 / 动作 | 通过标准 |
|---|---|---|
| 数据库 | `supabase db reset` | 无报错，8 表齐全 |
| 种子 | 打开 `/demo` | 12 任务、6 已提交、3 未认领、2 逾期 |
| 鉴权 | 用错 token 调 `get_activity` | 返回 forbidden |
| 参与者 | 打开 `/t/:token` | 免登录可见表单，可提交 |
| AI | 断开网络调 `ai-split` | 8s 内降级，界面提示用模板 |
| 部署 | 手机 4G 打开线上链接 | 首屏 <3s，`/demo` 可交互 |
