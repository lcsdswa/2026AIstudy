-- 派活 · 账号名单、登录与按人消息（在 001、002、003 之后执行）
-- 规则：
--   1. 只有 app_user 名单内的「姓名 + 学号」可以登录；
--   2. 活动、分工、附件全部在数据库；
--   3. 退回/验收消息写入每位负责人自己的 app_message；
--   4. 参与者上传材料后给活动创建者写一条未读提醒。

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- 表

create table if not exists app_user (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  student_id text not null unique,
  created_at timestamptz default now()
);

create table if not exists app_session (
  token text primary key,
  user_id uuid not null references app_user(id) on delete cascade,
  created_at timestamptz default now(),
  expires_at timestamptz not null
);

create table if not exists app_message (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_user(id) on delete cascade,
  activity_id uuid references activity(id) on delete cascade,
  task_id uuid references task(id) on delete cascade,
  type text not null check (type in ('upload', 'rejected', 'accepted')),
  title text not null,
  activity_title text not null,
  task_title text not null,
  body text,
  created_at timestamptz default now(),
  read_at timestamptz
);

alter table activity add column if not exists owner_user_id uuid references app_user(id);

create index if not exists app_session_user_idx on app_session (user_id, expires_at);
create index if not exists app_message_user_idx on app_message (user_id, created_at desc);
create index if not exists task_assignee_names_idx on task using gin (assignee_names);

alter table app_user enable row level security;
alter table app_session enable row level security;
alter table app_message enable row level security;

-- 名单示例：改成真实姓名与学号后执行（也可多次执行追加）
-- insert into app_user (name, student_id) values ('张三', '20230001')
-- on conflict (student_id) do update set name = excluded.name;

-- ---------------------------------------------------------------- 公共助手

create or replace function app_require_user(p_session text)
returns app_user
language plpgsql
security definer
as $$
declare
  v_user app_user;
begin
  if p_session is null or p_session = '' then
    raise exception 'unauthorized';
  end if;

  select u.* into v_user
  from app_session s
  join app_user u on u.id = s.user_id
  where s.token = p_session and s.expires_at > now();

  if v_user.id is null then
    raise exception 'unauthorized';
  end if;

  return v_user;
end $$;

create or replace function app_is_assignee(p_task task, p_user app_user)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from (
      select unnest(coalesce(p_task.assignee_names, '{}'::text[])) as name
      union all
      select regexp_split_to_table(coalesce(p_task.assignee_name, ''), '[、,，]')
    ) names
    where btrim(names.name) <> ''
      and regexp_replace(names.name, '\s+', '', 'g')
        = regexp_replace(p_user.name, '\s+', '', 'g')
  )
$$;

create or replace function app_is_owner(p_activity activity, p_user app_user)
returns boolean
language sql
stable
as $$
  select p_activity.owner_user_id is not null and p_activity.owner_user_id = p_user.id
$$;

create or replace function app_task_detail_json(p_task task)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'task', app_task_json(p_task),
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
      from task_field f where f.task_id = p_task.id and f.active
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
      from task_submission s where s.task_id = p_task.id
    ), '[]'::jsonb)
  )
$$;

create or replace function app_ensure_task_token(p_task uuid)
returns text
language plpgsql
security definer
as $$
declare
  v_token text;
begin
  update task
  set task_token = coalesce(task_token, encode(gen_random_bytes(24), 'base64url'))
  where id = p_task
  returning task_token into v_token;
  return v_token;
end $$;

-- ---------------------------------------------------------------- 登录

create or replace function login(p_name text, p_student_id text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user;
  v_token text;
begin
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_student_id), '') = '' then
    raise exception 'credentials_required';
  end if;

  select * into v_user
  from app_user u
  where u.student_id = regexp_replace(btrim(p_student_id), '\s+', '', 'g');

  if v_user.id is null then
    raise exception 'student_id_not_found';
  end if;

  if regexp_replace(v_user.name, '\s+', '', 'g')
     <> regexp_replace(btrim(p_name), '\s+', '', 'g') then
    raise exception 'name_mismatch';
  end if;

  delete from app_session where expires_at <= now();

  v_token := encode(gen_random_bytes(32), 'base64url');
  insert into app_session (token, user_id, expires_at)
  values (v_token, v_user.id, now() + interval '30 days');

  return jsonb_build_object(
    'token', v_token,
    'user', jsonb_build_object(
      'id', v_user.id,
      'name', v_user.name,
      'studentId', v_user.student_id
    )
  );
end $$;

create or replace function me(p_session text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
begin
  return jsonb_build_object('id', v_user.id, 'name', v_user.name, 'studentId', v_user.student_id);
end $$;

create or replace function logout(p_session text)
returns jsonb
language plpgsql
security definer
as $$
begin
  delete from app_session where token = p_session;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- 消息

create or replace function list_messages(p_session text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', m.id,
      'userId', m.user_id,
      'activityId', m.activity_id,
      'activityTitle', m.activity_title,
      'taskId', m.task_id,
      'taskTitle', m.task_title,
      'type', m.type,
      'title', m.title,
      'body', m.body,
      'createdAt', m.created_at,
      'readAt', m.read_at
    ) order by m.created_at desc)
    from app_message m
    where m.user_id = v_user.id
  ), '[]'::jsonb);
end $$;

create or replace function mark_messages_read(p_session text, p_ids text[] default null)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
begin
  update app_message
  set read_at = now()
  where user_id = v_user.id
    and read_at is null
    and (p_ids is null or id::text = any(p_ids));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- 我的分工

create or replace function list_my_tasks(p_session text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', t.id,
      'activityId', t.activity_id,
      'activityTitle', a.title,
      'activityEnded', (a.status = 'archived' or (a.ends_at is not null and a.ends_at <= now())),
      'departmentName', d.name,
      'title', t.title,
      'dueAt', t.due_at,
      'status', t.status,
      'reviewNote', t.review_note,
      'reviewedAt', t.reviewed_at,
      'attachmentCount', (select count(*) from task_attachment ta where ta.task_id = t.id),
      'done', coalesce(p.done, 0),
      'total', coalesce(p.total, 0)
    ) order by (t.review_note is null), t.due_at asc nulls last, t.seq)
    from task t
    join activity a on a.id = t.activity_id
    left join department d on d.id = t.department_id
    left join lateral app_task_progress(t.id) p on true
    where t.status <> 'cancelled' and app_is_assignee(t, v_user)
  ), '[]'::jsonb);
end $$;

create or replace function get_my_task(p_session text, p_task uuid)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_task task;
begin
  select * into v_task from task t where t.id = p_task;
  if v_task.id is null or not app_is_assignee(v_task, v_user) then
    raise exception 'forbidden';
  end if;
  return app_task_detail_json(v_task);
end $$;

create or replace function submit_my_field(
  p_session text,
  p_task uuid,
  p_field uuid,
  p_value_text text default null,
  p_file_url text default null
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_task task;
begin
  select * into v_task from task t where t.id = p_task;
  if v_task.id is null or not app_is_assignee(v_task, v_user) then
    raise exception 'forbidden';
  end if;
  return submit_field(app_ensure_task_token(p_task), p_field, p_value_text, p_file_url);
end $$;

create or replace function add_my_attachment(
  p_session text,
  p_task uuid,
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
  v_user app_user := app_require_user(p_session);
  v_task task;
  v_activity activity;
  v_result jsonb;
begin
  select * into v_task from task t where t.id = p_task;
  if v_task.id is null or not app_is_assignee(v_task, v_user) then
    raise exception 'forbidden';
  end if;

  select * into v_activity from activity a where a.id = v_task.activity_id;
  v_result := add_task_attachment(app_ensure_task_token(p_task), p_name, p_mime, p_size, p_data_url);

  if v_activity.owner_user_id is not null then
    update app_message
    set created_at = now(),
        title = coalesce(nullif(v_task.assignee_name, ''), '参与者') || ' 提交了材料',
        body = '活动「' || v_activity.title || '」· 分工「' || v_task.title || '」'
    where user_id = v_activity.owner_user_id
      and task_id = v_task.id
      and type = 'upload'
      and read_at is null;

    insert into app_message (user_id, activity_id, task_id, type, title, activity_title, task_title, body)
    select
      v_activity.owner_user_id,
      v_activity.id,
      v_task.id,
      'upload',
      coalesce(nullif(v_task.assignee_name, ''), '参与者') || ' 提交了材料',
      v_activity.title,
      v_task.title,
      '活动「' || v_activity.title || '」· 分工「' || v_task.title || '」'
    where not exists (
      select 1 from app_message m
      where m.user_id = v_activity.owner_user_id
        and m.task_id = v_task.id
        and m.type = 'upload'
        and m.read_at is null
    );
  end if;

  return v_result;
end $$;

create or replace function remove_my_attachment(p_session text, p_task uuid, p_attachment uuid)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_task task;
begin
  select * into v_task from task t where t.id = p_task;
  if v_task.id is null or not app_is_assignee(v_task, v_user) then
    raise exception 'forbidden';
  end if;
  return remove_task_attachment(app_ensure_task_token(p_task), p_attachment);
end $$;

-- ---------------------------------------------------------------- 负责人接口（按登录账号授权）

create or replace function create_activity_as_user(
  p_session text,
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
  v_user app_user := app_require_user(p_session);
  v_result jsonb;
  v_id uuid;
begin
  v_result := create_activity(p_title, p_kind, p_starts_at, p_ends_at, p_note, p_departments);
  v_id := (v_result -> 'activity' ->> 'id')::uuid;

  update activity set owner_user_id = v_user.id where id = v_id;

  return jsonb_set(v_result, '{activity,ownerUserId}', to_jsonb(v_user.id));
end $$;

create or replace function get_activity_as_user(p_session text, p_id uuid)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_activity activity;
  v_owner_name text;
  v_result jsonb;
begin
  select * into v_activity from activity a where a.id = p_id;
  if v_activity.id is null then
    raise exception 'forbidden';
  end if;

  if not app_is_owner(v_activity, v_user)
     and not exists (
       select 1 from task t
       where t.activity_id = v_activity.id
         and t.status <> 'cancelled'
         and app_is_assignee(t, v_user)
     ) then
    raise exception 'forbidden';
  end if;

  select u.name into v_owner_name from app_user u where u.id = v_activity.owner_user_id;

  v_result := get_activity(p_id, v_activity.owner_token);
  return jsonb_set(
    jsonb_set(
      v_result,
      '{activity,ownerUserId}',
      coalesce(to_jsonb(v_activity.owner_user_id), 'null'::jsonb)
    ),
    '{activity,ownerName}',
    coalesce(to_jsonb(v_owner_name), 'null'::jsonb)
  );
end $$;

create or replace function list_my_activities(p_session text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id,
      'title', a.title,
      'ownerUserId', a.owner_user_id,
      'status', a.status,
      'startsAt', a.starts_at,
      'endsAt', a.ends_at,
      'archivedAt', a.archived_at,
      'stats', app_activity_stats(a.id)
    ) order by a.created_at desc)
    from activity a
    where app_is_owner(a, v_user)
       or exists (
         select 1 from task t
         where t.activity_id = a.id
           and t.status <> 'cancelled'
           and app_is_assignee(t, v_user)
       )
  ), '[]'::jsonb);
end $$;

create or replace function update_activity_as_user(p_session text, p_activity uuid, p_patch jsonb)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_activity activity;
begin
  select * into v_activity from activity a where a.id = p_activity;
  if v_activity.id is null or not app_is_owner(v_activity, v_user) then
    raise exception 'forbidden';
  end if;
  return update_activity(p_activity, v_activity.owner_token, p_patch);
end $$;

create or replace function delete_activity_as_user(p_session text, p_activity uuid)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_activity activity;
begin
  select * into v_activity from activity a where a.id = p_activity;
  if v_activity.id is null or not app_is_owner(v_activity, v_user) then
    raise exception 'forbidden';
  end if;
  return delete_activity(p_activity, v_activity.owner_token);
end $$;

create or replace function upsert_task_as_user(p_session text, p_task jsonb)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_activity activity;
begin
  select * into v_activity from activity a where a.id = (p_task ->> 'activityId')::uuid;
  if v_activity.id is null or not app_is_owner(v_activity, v_user) then
    raise exception 'forbidden';
  end if;
  return upsert_task(p_task, v_activity.owner_token);
end $$;

create or replace function delete_task_as_user(p_session text, p_task uuid)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_activity activity;
begin
  select a.* into v_activity
  from activity a join task t on t.activity_id = a.id
  where t.id = p_task;
  if v_activity.id is null or not app_is_owner(v_activity, v_user) then
    raise exception 'forbidden';
  end if;
  return delete_task(p_task, v_activity.owner_token);
end $$;

create or replace function issue_task_token_as_user(p_session text, p_task uuid)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_activity activity;
begin
  select a.* into v_activity
  from activity a join task t on t.activity_id = a.id
  where t.id = p_task;
  if v_activity.id is null or not app_is_owner(v_activity, v_user) then
    raise exception 'forbidden';
  end if;
  return issue_task_token(p_task, v_activity.owner_token);
end $$;

create or replace function accept_task_as_user(p_session text, p_task uuid)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_task task;
  v_activity activity;
  v_result jsonb;
begin
  select * into v_task from task t where t.id = p_task;
  if v_task.id is null then
    raise exception 'task_not_found';
  end if;

  select * into v_activity from activity a where a.id = v_task.activity_id;
  if v_activity.id is null or not app_is_owner(v_activity, v_user) then
    raise exception 'forbidden';
  end if;

  v_result := accept_task(p_task, v_activity.owner_token);

  insert into app_message (user_id, activity_id, task_id, type, title, activity_title, task_title, body)
  select
    u.id,
    v_activity.id,
    v_task.id,
    'accepted',
    '「' || v_task.title || '」已通过验收',
    v_activity.title,
    v_task.title,
    '活动「' || v_activity.title || '」的材料已验收通过。'
  from app_user u
  where exists (
    select 1
    from (
      select unnest(coalesce(v_task.assignee_names, '{}'::text[])) as name
      union all
      select regexp_split_to_table(coalesce(v_task.assignee_name, ''), '[、,，]')
    ) names
    where btrim(names.name) <> ''
      and regexp_replace(names.name, '\s+', '', 'g')
        = regexp_replace(u.name, '\s+', '', 'g')
  );

  return v_result;
end $$;

create or replace function reject_task_as_user(p_session text, p_task uuid, p_note text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user app_user := app_require_user(p_session);
  v_task task;
  v_activity activity;
  v_result jsonb;
begin
  select * into v_task from task t where t.id = p_task;
  if v_task.id is null then
    raise exception 'task_not_found';
  end if;

  select * into v_activity from activity a where a.id = v_task.activity_id;
  if v_activity.id is null or not app_is_owner(v_activity, v_user) then
    raise exception 'forbidden';
  end if;

  v_result := reject_task(p_task, v_activity.owner_token, p_note);

  insert into app_message (user_id, activity_id, task_id, type, title, activity_title, task_title, body)
  select
    u.id,
    v_activity.id,
    v_task.id,
    'rejected',
    '「' || v_task.title || '」被退回',
    v_activity.title,
    v_task.title,
    '活动「' || v_activity.title || '」的验收未通过：' || btrim(p_note)
  from app_user u
  where exists (
    select 1
    from (
      select unnest(coalesce(v_task.assignee_names, '{}'::text[])) as name
      union all
      select regexp_split_to_table(coalesce(v_task.assignee_name, ''), '[、,，]')
    ) names
    where btrim(names.name) <> ''
      and regexp_replace(names.name, '\s+', '', 'g')
        = regexp_replace(u.name, '\s+', '', 'g')
  );

  return v_result;
end $$;
