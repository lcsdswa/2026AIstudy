-- 派活 · 后端应用层（在 001_init.sql 之后执行）
-- 目标：让现有前端 DataSource 接口完整跑在 Supabase 上
-- 安全模型：业务表全部开启 RLS 且不建 policy，读写只经 SECURITY DEFINER RPC
-- 文件：参与者上传的图片/文件以 dataUrl 存入 task_attachment，无需配置 Storage

-- ---------------------------------------------------------------- 字段补齐

alter table activity add column if not exists note text;
alter table department add column if not exists headcount int;
alter table task add column if not exists assignee_names text[];
alter table task add column if not exists review_note text;
alter table task add column if not exists reviewed_at timestamptz;

-- ---------------------------------------------------------------- 附件

create table if not exists task_attachment (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references task(id) on delete cascade,
  name text not null,
  mime text not null default 'application/octet-stream',
  size int not null,
  data_url text not null,
  uploaded_at timestamptz not null default now()
);

alter table task_attachment enable row level security;

create index if not exists task_attachment_task_idx on task_attachment (task_id, uploaded_at);

-- ---------------------------------------------------------------- 清理旧版 RPC（签名变化）

drop function if exists create_activity(text, text, timestamptz, timestamptz);
drop function if exists get_activity(uuid, text);
drop function if exists upsert_task(jsonb, text);
drop function if exists delete_task(uuid, text);
drop function if exists issue_task_token(uuid, text);
drop function if exists get_task_by_token(text);
drop function if exists submit_field(text, uuid, text, text);
drop function if exists list_departments(uuid, text);

-- ---------------------------------------------------------------- 公共 JSON 映射

create or replace function app_task_progress(p_task uuid)
returns table (done int, total int)
language sql
stable
as $$
  select
    count(distinct s.field_id) filter (where s.status in ('submitted', 'approved'))::int,
    count(f.id)::int
  from task_field f
  left join task_submission s on s.field_id = f.id and s.task_id = f.task_id
  where f.task_id = p_task and f.active
$$;

create or replace function app_activity_json(a activity)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', a.id,
    'title', a.title,
    'kind', a.kind,
    'startsAt', a.starts_at,
    'endsAt', a.ends_at,
    'note', a.note,
    'ownerToken', a.owner_token,
    'status', a.status,
    'archivedAt', a.archived_at,
    'createdAt', a.created_at
  )
$$;

create or replace function app_attachment_json(a task_attachment)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', a.id,
    'taskId', a.task_id,
    'name', a.name,
    'mime', a.mime,
    'size', a.size,
    'dataUrl', a.data_url,
    'uploadedAt', a.uploaded_at
  )
$$;

create or replace function app_task_json(t task)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', t.id,
    'activityId', t.activity_id,
    'departmentId', t.department_id,
    'seq', t.seq,
    'title', t.title,
    'assigneeName', t.assignee_name,
    'assigneeNames', coalesce(t.assignee_names, '{}'::text[]),
    'assigneeContact', t.assignee_contact,
    'dueAt', t.due_at,
    'status', t.status,
    'taskToken', null,
    'nudgeCount', t.nudge_count,
    'reviewNote', t.review_note,
    'reviewedAt', t.reviewed_at,
    'done', coalesce(p.done, 0),
    'total', coalesce(p.total, 0),
    'attachments', coalesce((
      select jsonb_agg(app_attachment_json(a) order by a.uploaded_at)
      from task_attachment a
      where a.task_id = t.id
    ), '[]'::jsonb)
  )
  from app_task_progress(t.id) p
$$;

create or replace function app_activity_stats(p_activity uuid)
returns jsonb
language sql
stable
as $$
  with rows as (
    select
      t.status,
      t.assignee_name,
      t.due_at,
      case
        when t.status = 'done' then true
        when coalesce(p.total, 0) > 0 and coalesce(p.done, 0) >= p.total then true
        else false
      end as complete
    from task t
    left join lateral app_task_progress(t.id) p on true
    where t.activity_id = p_activity and t.status <> 'cancelled'
  )
  select jsonb_build_object(
    'done', count(*) filter (where complete),
    'total', count(*),
    'unassigned', count(*) filter (where assignee_name is null),
    'late', count(*) filter (where not complete and due_at is not null and due_at < now())
  )
  from rows
$$;

-- ---------------------------------------------------------------- RPC: 建活动

create or replace function create_activity(
  p_title text,
  p_kind text,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_note text default null,
  p_departments jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity activity;
  v_token text := encode(gen_random_bytes(24), 'base64url');
  v_dept jsonb;
  v_sort int := 0;
begin
  if p_title is null or btrim(p_title) = '' then
    raise exception 'title_required';
  end if;

  insert into activity (title, kind, starts_at, ends_at, note, owner_token)
  values (p_title, p_kind, p_starts_at, p_ends_at, nullif(p_note, ''), v_token)
  returning * into v_activity;

  for v_dept in select * from jsonb_array_elements(coalesce(p_departments, '[]'::jsonb)) loop
    v_sort := v_sort + 1;
    insert into department (activity_id, name, sort, headcount)
    values (
      v_activity.id,
      coalesce(nullif(v_dept ->> 'name', ''), '部门 ' || v_sort),
      v_sort,
      nullif(v_dept ->> 'headcount', '')::int
    );
  end loop;

  insert into activity_event (activity_id, actor, action, payload)
  values (v_activity.id, 'owner', 'create_activity', jsonb_build_object('title', p_title));

  return jsonb_build_object(
    'activity', app_activity_json(v_activity),
    'ownerToken', v_token
  );
end $$;

-- ---------------------------------------------------------------- RPC: 活动详情

create or replace function get_activity(p_id uuid, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity activity;
begin
  select * into v_activity
  from activity a
  where a.id = p_id and a.owner_token = p_owner;

  if v_activity.id is null then
    raise exception 'forbidden';
  end if;

  return jsonb_build_object(
    'activity', app_activity_json(v_activity),
    'departments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id,
        'activityId', d.activity_id,
        'name', d.name,
        'sort', d.sort,
        'headcount', d.headcount
      ) order by d.sort)
      from department d where d.activity_id = p_id
    ), '[]'::jsonb),
    'tasks', coalesce((
      select jsonb_agg(app_task_json(t) order by t.seq)
      from task t where t.activity_id = p_id and t.status <> 'cancelled'
    ), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------- RPC: 我的活动

create or replace function list_owner_activities(p_tokens text[])
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_json order by created_at desc), '[]'::jsonb)
  from (
    select
      app_activity_stats(a.id) as stats,
      jsonb_build_object(
        'id', a.id,
        'title', a.title,
        'status', a.status,
        'startsAt', a.starts_at,
        'endsAt', a.ends_at,
        'archivedAt', a.archived_at,
        'stats', app_activity_stats(a.id)
      ) as row_json,
      a.created_at
    from activity a
    where a.owner_token = any(coalesce(p_tokens, '{}'::text[]))
  ) s
$$;

-- ---------------------------------------------------------------- RPC: 修改活动

create or replace function update_activity(p_activity uuid, p_owner text, p_patch jsonb)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity activity;
  v_dept jsonb;
  v_kept uuid[] := '{}';
  v_sort int := 0;
begin
  if not exists (
    select 1 from activity a where a.id = p_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  update activity set
    title = coalesce(nullif(p_patch ->> 'title', ''), title),
    kind = coalesce(p_patch ->> 'kind', kind),
    starts_at = case when p_patch ? 'startsAt' then nullif(p_patch ->> 'startsAt', '')::timestamptz else starts_at end,
    ends_at = case when p_patch ? 'endsAt' then nullif(p_patch ->> 'endsAt', '')::timestamptz else ends_at end,
    note = case when p_patch ? 'note' then nullif(p_patch ->> 'note', '') else note end
  where id = p_activity
  returning * into v_activity;

  if p_patch ? 'departments' then
    for v_dept in select * from jsonb_array_elements(coalesce(p_patch -> 'departments', '[]'::jsonb)) loop
      if coalesce(v_dept ->> 'id', '') <> '' then
        v_kept := array_append(v_kept, (v_dept ->> 'id')::uuid);
      end if;
    end loop;

    -- 删掉被移除部门下的任务，再删部门
    delete from task
    where department_id in (
      select d.id from department d
      where d.activity_id = p_activity and not (d.id = any(v_kept))
    );
    delete from department
    where activity_id = p_activity and not (id = any(v_kept));

    for v_dept in select * from jsonb_array_elements(coalesce(p_patch -> 'departments', '[]'::jsonb)) loop
      v_sort := v_sort + 1;
      if coalesce(v_dept ->> 'id', '') <> '' then
        update department set
          name = coalesce(nullif(v_dept ->> 'name', ''), name),
          headcount = nullif(v_dept ->> 'headcount', '')::int,
          sort = v_sort
        where id = (v_dept ->> 'id')::uuid and activity_id = p_activity;
      else
        insert into department (activity_id, name, sort, headcount)
        values (
          p_activity,
          coalesce(nullif(v_dept ->> 'name', ''), '部门 ' || v_sort),
          v_sort,
          nullif(v_dept ->> 'headcount', '')::int
        );
      end if;
    end loop;
  end if;

  insert into activity_event (activity_id, actor, action, payload)
  values (p_activity, 'owner', 'update_activity', '{}'::jsonb);

  return app_activity_json(v_activity);
end $$;

-- ---------------------------------------------------------------- RPC: 删除活动

create or replace function delete_activity(p_activity uuid, p_owner text)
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

  delete from activity where id = p_activity;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- RPC: 新建/更新分工

create or replace function upsert_task(p_task jsonb, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity uuid := (p_task ->> 'activityId')::uuid;
  v_task_id uuid;
  v_seq int;
  v_result task;
  v_field jsonb;
  v_names text[] := coalesce(
    array(
      select jsonb_array_elements_text(
        case
          when jsonb_typeof(p_task -> 'assigneeNames') = 'array' then p_task -> 'assigneeNames'
          else '[]'::jsonb
        end
      )
    ),
    '{}'::text[]
  );
  v_assignee text := case
    when array_length(v_names, 1) is null then null
    else array_to_string(v_names, '、')
  end;
begin
  if not exists (
    select 1 from activity a where a.id = v_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  if p_task ? 'id' and coalesce(p_task ->> 'id', '') <> '' then
    v_task_id := (p_task ->> 'id')::uuid;

    update task set
      department_id = nullif(p_task ->> 'departmentId', '')::uuid,
      title = p_task ->> 'title',
      assignee_name = v_assignee,
      assignee_names = v_names,
      assignee_contact = p_task ->> 'assigneeContact',
      due_at = nullif(p_task ->> 'dueAt', '')::timestamptz
    where id = v_task_id and activity_id = v_activity
    returning * into v_result;

    if v_result.id is null then
      raise exception 'task_not_found';
    end if;
  else
    select coalesce(max(seq), 0) + 1 into v_seq from task where activity_id = v_activity;

    insert into task (
      activity_id, department_id, seq, title,
      assignee_name, assignee_names, assignee_contact, due_at
    )
    values (
      v_activity,
      nullif(p_task ->> 'departmentId', '')::uuid,
      v_seq,
      p_task ->> 'title',
      v_assignee,
      v_names,
      p_task ->> 'assigneeContact',
      nullif(p_task ->> 'dueAt', '')::timestamptz
    )
    returning * into v_result;

    v_task_id := v_result.id;
  end if;

  if p_task ? 'fields' then
    for v_field in select * from jsonb_array_elements(coalesce(p_task -> 'fields', '[]'::jsonb)) loop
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

  return app_task_json(v_result);
end $$;

-- ---------------------------------------------------------------- RPC: 删除分工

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

-- ---------------------------------------------------------------- RPC: 签发提交链接

create or replace function issue_task_token(p_task uuid, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity uuid;
  v_token text;
begin
  select t.activity_id, t.task_token into v_activity, v_token
  from task t where t.id = p_task;

  if v_activity is null or not exists (
    select 1 from activity a where a.id = v_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  if v_token is null or v_token = '' then
    v_token := encode(gen_random_bytes(24), 'base64url');
    update task set task_token = v_token where id = p_task;
  end if;

  insert into activity_event (activity_id, actor, action, payload)
  values (v_activity, 'owner', 'issue_task_token', jsonb_build_object('task_id', p_task));

  return jsonb_build_object('taskToken', v_token);
end $$;

-- ---------------------------------------------------------------- RPC: 参与者读取

create or replace function get_task_by_token(p_token text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_task task;
begin
  select * into v_task from task t where t.task_token = p_token;

  if v_task.id is null then
    raise exception 'forbidden';
  end if;

  return jsonb_build_object(
    'task', app_task_json(v_task),
    'fields', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id,
        'taskId', f.task_id,
        'label', f.label,
        'type', f.type,
        'required', f.required,
        'active', f.active,
        'sort', f.sort
      ) order by f.sort)
      from task_field f where f.task_id = v_task.id and f.active
    ), '[]'::jsonb),
    'submissions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'taskId', s.task_id,
        'fieldId', s.field_id,
        'valueText', s.value_text,
        'fileUrl', s.file_url,
        'status', s.status,
        'submittedAt', s.submitted_at
      ) order by s.submitted_at)
      from task_submission s where s.task_id = v_task.id
    ), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------- RPC: 提交字段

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

  return jsonb_build_object(
    'id', v_submission.id,
    'taskId', v_submission.task_id,
    'fieldId', v_submission.field_id,
    'valueText', v_submission.value_text,
    'fileUrl', v_submission.file_url,
    'status', v_submission.status,
    'submittedAt', v_submission.submitted_at
  );
end $$;

-- ---------------------------------------------------------------- RPC: 上传 / 移除附件

create or replace function add_task_attachment(
  p_token text,
  p_name text,
  p_mime text,
  p_size int,
  p_data_url text
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_task task;
  v_attachment task_attachment;
  v_count int;
begin
  select * into v_task from task t where t.task_token = p_token;
  if v_task.id is null then
    raise exception 'forbidden';
  end if;
  if v_task.status = 'done' then
    raise exception 'already_reviewed';
  end if;
  if p_size is null or p_size <= 0 or p_size > 1572864 then
    raise exception 'file_too_large';
  end if;
  if p_data_url is null or p_data_url = '' then
    raise exception 'file_empty';
  end if;

  select count(*) into v_count from task_attachment a where a.task_id = v_task.id;
  if v_count >= 3 then
    raise exception 'too_many_files';
  end if;

  insert into task_attachment (task_id, name, mime, size, data_url)
  values (
    v_task.id,
    coalesce(nullif(p_name, ''), '未命名文件'),
    coalesce(nullif(p_mime, ''), 'application/octet-stream'),
    p_size,
    p_data_url
  )
  returning * into v_attachment;

  update task set
    status = case when status = 'open' then 'submitted' else status end,
    review_note = null,
    reviewed_at = null
  where id = v_task.id;

  insert into activity_event (activity_id, actor, action, payload)
  values (v_task.activity_id, 'assignee', 'upload_attachment', jsonb_build_object('task_id', v_task.id));

  return app_attachment_json(v_attachment);
end $$;

create or replace function remove_task_attachment(p_token text, p_attachment uuid)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_task task;
begin
  select * into v_task from task t where t.task_token = p_token;
  if v_task.id is null then
    raise exception 'forbidden';
  end if;
  if v_task.status = 'done' then
    raise exception 'already_reviewed';
  end if;

  delete from task_attachment where id = p_attachment and task_id = v_task.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- RPC: 验收 / 退回

create or replace function accept_task(p_task uuid, p_owner text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity uuid;
  v_result task;
begin
  select t.activity_id into v_activity from task t where t.id = p_task;
  if v_activity is null or not exists (
    select 1 from activity a where a.id = v_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;

  update task set
    status = 'done',
    review_note = null,
    reviewed_at = now()
  where id = p_task
  returning * into v_result;

  insert into activity_event (activity_id, actor, action, payload)
  values (v_activity, 'owner', 'accept_task', jsonb_build_object('task_id', p_task));

  return app_task_json(v_result);
end $$;

create or replace function reject_task(p_task uuid, p_owner text, p_note text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_activity uuid;
  v_result task;
  v_note text := btrim(coalesce(p_note, ''));
begin
  select t.activity_id into v_activity from task t where t.id = p_task;
  if v_activity is null or not exists (
    select 1 from activity a where a.id = v_activity and a.owner_token = p_owner
  ) then
    raise exception 'forbidden';
  end if;
  if v_note = '' then
    raise exception 'note_required';
  end if;

  update task set
    status = 'open',
    review_note = v_note,
    reviewed_at = now()
  where id = p_task
  returning * into v_result;

  insert into activity_event (activity_id, actor, action, payload)
  values (
    v_activity,
    'owner',
    'reject_task',
    jsonb_build_object('task_id', p_task, 'note', v_note)
  );

  return app_task_json(v_result);
end $$;
