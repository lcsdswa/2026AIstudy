-- 派活 · 总负责人消息（在 001、002 之后执行）

create or replace function list_owner_messages(p_tokens text[])
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id,
    'activityId', t.activity_id,
    'activityTitle', a.title,
    'taskId', t.id,
    'taskTitle', t.title,
    'assigneeName', t.assignee_name,
    'attachmentCount', (
      select count(*) from task_attachment ta where ta.task_id = t.id
    ),
    'latestUploadAt', (
      select max(ta.uploaded_at) from task_attachment ta where ta.task_id = t.id
    )
  ) order by (
    select max(ta.uploaded_at) from task_attachment ta where ta.task_id = t.id
  ) desc nulls last), '[]'::jsonb)
  from task t
  join activity a on a.id = t.activity_id
  where a.owner_token = any(coalesce(p_tokens, '{}'::text[]))
    and t.status = 'submitted'
    and exists (
      select 1 from task_attachment ta where ta.task_id = t.id
    )
$$;
