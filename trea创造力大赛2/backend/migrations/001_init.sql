-- 派活 · 初始化脚本
-- 建表顺序：pgcrypto -> 8 张表 -> 索引 -> 统一开启 RLS -> RPC
-- 安全模型：所有表开启 RLS 且不建任何 permissive policy；访问只经 SECURITY DEFINER RPC

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- 表

create table if not exists activity (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null check (kind in ('gala', 'contest', 'recruit', 'lecture', 'practice')),
  starts_at timestamptz,
  ends_at timestamptz,
  owner_token text not null unique,
  status text not null default 'active' check (status in ('active', 'archived')),
  archived_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists department (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activity(id) on delete cascade,
  name text not null,
  sort int default 0
);

create table if not exists task (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activity(id) on delete cascade,
  department_id uuid references department(id) on delete set null,
  seq int not null,
  title text not null,
  assignee_name text,
  assignee_contact text,
  due_at timestamptz,
  status text not null default 'open' check (status in ('open', 'submitted', 'done', 'cancelled')),
  task_token text unique,
  nudge_count int not null default 0,
  created_at timestamptz default now()
);

create table if not exists task_field (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references task(id) on delete cascade,
  label text not null,
  type text not null check (type in ('text', 'longtext', 'file', 'link')),
  required boolean not null default true,
  active boolean not null default true,
  sort int default 0
);

create table if not exists task_submission (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references task(id) on delete cascade,
  field_id uuid not null references task_field(id) on delete cascade,
  value_text text,
  file_url text,
  status text not null default 'submitted' check (status in ('draft', 'submitted', 'approved', 'rejected')),
  submitted_at timestamptz default now(),
  unique (task_id, field_id)
);

create table if not exists activity_template (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null,
  payload jsonb not null,
  created_at timestamptz default now()
);

create table if not exists activity_event (
  id bigserial primary key,
  activity_id uuid references activity(id) on delete cascade,
  actor text,
  action text not null,
  payload jsonb,
  created_at timestamptz default now()
);

create table if not exists ai_invocation (
  id bigserial primary key,
  activity_id uuid references activity(id) on delete set null,
  prompt text,
  raw_response text,
  ok boolean,
  latency_ms int,
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------- 索引

create index if not exists task_activity_dept_seq_idx on task (activity_id, department_id, seq);
create unique index if not exists task_activity_seq_idx on task (activity_id, seq);
create index if not exists task_field_task_idx on task_field (task_id, sort);
create index if not exists task_submission_task_idx on task_submission (task_id);

-- ---------------------------------------------------------------- RLS

alter table activity enable row level security;
alter table department enable row level security;
alter table task enable row level security;
alter table task_field enable row level security;
alter table task_submission enable row level security;
alter table activity_template enable row level security;
alter table activity_event enable row level security;
alter table ai_invocation enable row level security;

-- ---------------------------------------------------------------- 进度口径

-- 任务完成：所有 active 字段都存在 approved 提交
create or replace function task_progress(p_task uuid)
returns table (done int, total int)
language sql
stable
as $$
  select
    count(distinct s.field_id) filter (where s.status = 'approved')::int,
    count(f.id)::int
  from task_field f
  left join task_submission s on s.field_id = f.id and s.task_id = f.task_id
  where f.task_id = p_task and f.active
$$;

-- ---------------------------------------------------------------- RPC 1: 建活动

create or replace function create_activity(
  title text,
  kind text,
  starts_at timestamptz default null,
  ends_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity activity;
  v_token text := encode(gen_random_bytes(24), 'base64url');
begin
  insert into activity (title, kind, starts_at, ends_at, owner_token)
  values (title, kind, starts_at, ends_at, v_token)
  returning * into v_activity;

  insert into activity_event (activity_id, actor, action, payload)
  values (v_activity.id, 'owner', 'create_activity', jsonb_build_object('title', title));

  return jsonb_build_object(
    'activity', to_jsonb(v_activity) - 'owner_token',
    'owner_token', v_token
  );
end $$;

-- ---------------------------------------------------------------- RPC 2: 活动看板聚合

create or replace function get_activity(p_id uuid, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
declare
  result jsonb;
begin
  if not exists (
    select 1 from activity a where a.id = p_id and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  select jsonb_build_object(
    'activity', to_jsonb(a) - 'owner_token',
    'departments', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.sort)
      from department d where d.activity_id = p_id
    ), '[]'::jsonb),
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id,
        'activity_id', t.activity_id,
        'department_id', t.department_id,
        'seq', t.seq,
        'title', t.title,
        'assignee_name', t.assignee_name,
        'assignee_contact', t.assignee_contact,
        'due_at', t.due_at,
        'status', t.status,
        'nudge_count', t.nudge_count,
        'done', coalesce(p.done, 0),
        'total', coalesce(p.total, 0)
      ) order by t.seq)
      from task t
      left join lateral task_progress(t.id) p on true
      where t.activity_id = p_id and t.status <> 'cancelled'
    ), '[]'::jsonb)
  )
  into result
  from activity a
  where a.id = p_id;

  return result;
end $$;

-- ---------------------------------------------------------------- RPC 3: 部门列表

create or replace function list_departments(p_activity uuid, p_owner text)
returns setof department
language plpgsql
security definer
as $$
begin
  if not exists (
    select 1 from activity a where a.id = p_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  return query
    select * from department d where d.activity_id = p_activity order by d.sort;
end $$;

-- ---------------------------------------------------------------- RPC 4: 新建/更新任务

create or replace function upsert_task(p_task jsonb, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity uuid := (p_task ->> 'activity_id')::uuid;
  v_task_id uuid;
  v_seq int;
  v_result task;
  v_field jsonb;
begin
  if not exists (
    select 1 from activity a where a.id = v_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  if p_task ? 'id' and p_task ->> 'id' is not null then
    v_task_id := (p_task ->> 'id')::uuid;

    update task set
      department_id = nullif(p_task ->> 'department_id', '')::uuid,
      title = p_task ->> 'title',
      assignee_name = p_task ->> 'assignee_name',
      assignee_contact = p_task ->> 'assignee_contact',
      due_at = nullif(p_task ->> 'due_at', '')::timestamptz
    where id = v_task_id and activity_id = v_activity
    returning * into v_result;
  else
    select coalesce(max(seq), 0) + 1 into v_seq from task where activity_id = v_activity;

    insert into task (activity_id, department_id, seq, title, assignee_name, assignee_contact, due_at)
    values (
      v_activity,
      nullif(p_task ->> 'department_id', '')::uuid,
      v_seq,
      p_task ->> 'title',
      p_task ->> 'assignee_name',
      p_task ->> 'assignee_contact',
      nullif(p_task ->> 'due_at', '')::timestamptz
    )
    returning * into v_result;

    v_task_id := v_result.id;
  end if;

  if p_task ? 'fields' then
    for v_field in select * from jsonb_array_elements(p_task -> 'fields') loop
      insert into task_field (task_id, label, type, required, sort)
      values (
        v_task_id,
        v_field ->> 'label',
        v_field ->> 'type',
        coalesce((v_field ->> 'required')::boolean, true),
        0
      );
    end loop;
  end if;

  insert into activity_event (activity_id, actor, action, payload)
  values (v_activity, 'owner', 'upsert_task', jsonb_build_object('task_id', v_task_id));

  return to_jsonb(v_result);
end $$;

-- ---------------------------------------------------------------- RPC 5: 删除任务

create or replace function delete_task(p_task uuid, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity uuid;
begin
  select t.activity_id into v_activity from task t where t.id = p_task;

  if v_activity is null or not exists (
    select 1 from activity a where a.id = v_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  delete from task where id = p_task;

  insert into activity_event (activity_id, actor, action, payload)
  values (v_activity, 'owner', 'delete_task', jsonb_build_object('task_id', p_task));

  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- RPC 6: 签发参与者链接

create or replace function issue_task_token(p_task uuid, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity uuid;
  v_token text := encode(gen_random_bytes(24), 'base64url');
begin
  select t.activity_id into v_activity from task t where t.id = p_task;

  if v_activity is null or not exists (
    select 1 from activity a where a.id = v_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  -- 旧值直接覆盖，旧链接立即失效
  update task set task_token = v_token where id = p_task;

  insert into activity_event (activity_id, actor, action, payload)
  values (v_activity, 'owner', 'issue_task_token', jsonb_build_object('task_id', p_task));

  return jsonb_build_object('task_token', v_token);
end $$;

-- ---------------------------------------------------------------- RPC 7: 参与者读取任务

create or replace function get_task_by_token(p_token text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_task task;
  result jsonb;
begin
  select * into v_task from task t where t.task_token = p_token;
  if v_task.id is null then
    raise exception 'forbidden';
  end if;

  select jsonb_build_object(
    'task', to_jsonb(v_task) - 'task_token',
    'fields', coalesce((
      select jsonb_agg(to_jsonb(f) order by f.sort)
      from task_field f where f.task_id = v_task.id and f.active
    ), '[]'::jsonb),
    'submissions', coalesce((
      select jsonb_agg(to_jsonb(s))
      from task_submission s where s.task_id = v_task.id
    ), '[]'::jsonb)
  )
  into result;

  return result;
end $$;

-- ---------------------------------------------------------------- RPC 8: 提交

create or replace function submit_field(
  task_token text,
  field_id uuid,
  value_text text default null,
  file_url text default null
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_task task;
  v_submission task_submission;
begin
  select * into v_task from task t where t.task_token = submit_field.task_token;
  if v_task.id is null then
    raise exception 'forbidden';
  end if;

  if not exists (
    select 1 from task_field f where f.id = field_id and f.task_id = v_task.id and f.active
  ) then
    raise exception 'field_not_found';
  end if;

  insert into task_submission (task_id, field_id, value_text, file_url, status, submitted_at)
  values (v_task.id, field_id, value_text, file_url, 'submitted', now())
  on conflict (task_id, field_id) do update set
    value_text = excluded.value_text,
    file_url = excluded.file_url,
    status = excluded.status,
    submitted_at = excluded.submitted_at
  returning * into v_submission;

  update task set status = 'submitted' where id = v_task.id and status = 'open';

  insert into activity_event (activity_id, actor, action, payload)
  values (v_task.activity_id, 'assignee', 'submit_field', jsonb_build_object('task_id', v_task.id));

  return to_jsonb(v_submission) - 'task_id';
end $$;

-- ---------------------------------------------------------------- RPC 9: 存草稿

create or replace function save_draft(
  task_token text,
  field_id uuid,
  value_text text default null,
  file_url text default null
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_task task;
begin
  select * into v_task from task t where t.task_token = save_draft.task_token;
  if v_task.id is null then
    raise exception 'forbidden';
  end if;

  insert into task_submission (task_id, field_id, value_text, file_url, status, submitted_at)
  values (v_task.id, field_id, value_text, file_url, 'draft', now())
  on conflict (task_id, field_id) do update set
    value_text = excluded.value_text,
    file_url = excluded.file_url
  where task_submission.status = 'draft';

  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- RPC 10: 催办清单

create or replace function nudge_list(p_activity uuid, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
begin
  if not exists (
    select 1 from activity a where a.id = p_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'assignee_name', g.assignee_name,
      'task_titles', g.titles,
      'links', g.links
    ) order by g.assignee_name)
    from (
      select
        t.assignee_name,
        jsonb_agg(t.title order by t.seq) as titles,
        jsonb_agg('/t/' || t.task_token order by t.seq) as links
      from task t
      left join lateral task_progress(t.id) p on true
      where t.activity_id = p_activity
        and t.status in ('open', 'submitted')
        and t.assignee_name is not null
        and coalesce(p.done, 0) < coalesce(p.total, 0)
      group by t.assignee_name
    ) g
  ), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- RPC 11: 导出矩阵

create or replace function export_rows(p_activity uuid, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
begin
  if not exists (
    select 1 from activity a where a.id = p_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'seq', t.seq,
      'title', t.title,
      'assignee_name', t.assignee_name,
      'due_at', t.due_at,
      'fields', coalesce((
        select jsonb_agg(jsonb_build_object(
          'label', f.label,
          'value', coalesce(s.value_text, s.file_url),
          'status', s.status
        ) order by f.sort)
        from task_field f
        left join task_submission s on s.field_id = f.id and s.task_id = t.id
        where f.task_id = t.id and f.active
      ), '[]'::jsonb)
    ) order by t.seq)
    from task t
    where t.activity_id = p_activity and t.status <> 'cancelled'
  ), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- RPC 12: 复制活动骨架

create or replace function clone_activity(p_activity uuid, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_src activity;
  v_new activity;
  v_dept record;
  v_dept_map jsonb := '{}'::jsonb;
  v_new_dept uuid;
  v_new_task uuid;
  v_task record;
begin
  select * into v_src from activity a where a.id = p_activity and a.owner_token = p_owner;
  if v_src.id is null then
    raise exception 'forbidden';
  end if;

  insert into activity (title, kind, starts_at, ends_at, owner_token)
  values (v_src.title || '（副本）', v_src.kind, v_src.starts_at, v_src.ends_at, encode(gen_random_bytes(24), 'base64url'))
  returning * into v_new;

  for v_dept in select * from department d where d.activity_id = p_activity order by d.sort loop
    insert into department (activity_id, name, sort)
    values (v_new.id, v_dept.name, v_dept.sort)
    returning id into v_new_dept;

    v_dept_map := v_dept_map || jsonb_build_object(v_dept.id::text, v_new_dept::text);
  end loop;

  -- 只复制部门与任务骨架，不复制提交
  for v_task in select * from task t where t.activity_id = p_activity and t.status <> 'cancelled' loop
    insert into task (activity_id, department_id, seq, title, assignee_name, assignee_contact, due_at)
    values (
      v_new.id,
      nullif(v_dept_map ->> v_task.department_id::text, '')::uuid,
      v_task.seq,
      v_task.title,
      v_task.assignee_name,
      v_task.assignee_contact,
      v_task.due_at
    )
    returning id into v_new_task;

    insert into task_field (task_id, label, type, required, active, sort)
    select v_new_task, f.label, f.type, f.required, f.active, f.sort
    from task_field f
    where f.task_id = v_task.id;
  end loop;

  insert into activity_event (activity_id, actor, action, payload)
  values (v_new.id, 'owner', 'clone_activity', jsonb_build_object('from', p_activity));

  return jsonb_build_object('activity_id', v_new.id);
end $$;
