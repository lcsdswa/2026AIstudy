import { getSupabase } from './supabase'

export type ActivityKind = 'gala' | 'contest' | 'recruit' | 'lecture' | 'practice'
export type TaskStatus = 'open' | 'submitted' | 'done' | 'cancelled'
export type FieldType = 'text' | 'longtext' | 'file' | 'link'
export type SubmissionStatus = 'draft' | 'submitted' | 'approved' | 'rejected'

export interface Activity {
  id: string
  title: string
  kind: ActivityKind
  starts_at: string | null
  ends_at: string | null
  status: 'active' | 'archived'
  archived_at: string | null
  created_at: string
}

export interface Department {
  id: string
  activity_id: string
  name: string
  sort: number
}

export interface Task {
  id: string
  activity_id: string
  department_id: string | null
  seq: number
  title: string
  assignee_name: string | null
  assignee_contact: string | null
  due_at: string | null
  status: TaskStatus
  nudge_count: number
  done: number
  total: number
}

export interface TaskField {
  id: string
  task_id: string
  label: string
  type: FieldType
  required: boolean
  active: boolean
  sort: number
}

export interface TaskSubmission {
  id: string
  task_id: string
  field_id: string
  value_text: string | null
  file_url: string | null
  status: SubmissionStatus
  submitted_at: string
}

export interface ActivityBundle {
  activity: Activity
  departments: Department[]
  tasks: Task[]
}

export interface TaskDetail {
  task: Task
  fields: TaskField[]
  submissions: TaskSubmission[]
}

export interface NudgeEntry {
  assignee_name: string
  task_titles: string[]
  links: string[]
}

export interface ExportRow {
  seq: number
  title: string
  assignee_name: string | null
  due_at: string | null
  fields: { label: string; value: string | null; status: SubmissionStatus | null }[]
}

export interface TaskDraftInput {
  id?: string
  activity_id: string
  department_id?: string | null
  title: string
  assignee_name?: string | null
  assignee_contact?: string | null
  due_at?: string | null
  fields?: { label: string; type: FieldType; required?: boolean }[]
}

async function callRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().rpc(fn, args)
  if (error) {
    throw new Error(error.message || `RPC ${fn} 调用失败`)
  }
  return data as T
}

/** 1. 建活动：公开调用，返回活动与 owner_token */
export function createActivity(input: {
  title: string
  kind: ActivityKind
  starts_at?: string | null
  ends_at?: string | null
}): Promise<{ activity: Activity; owner_token: string }> {
  return callRpc('create_activity', input)
}

/** 2. 活动看板聚合：一次取活动 + 部门 + 任务 + 进度 */
export function getActivity(activityId: string, ownerToken: string): Promise<ActivityBundle> {
  return callRpc('get_activity', { p_id: activityId, p_owner: ownerToken })
}

/** 3. 部门列表 */
export function listDepartments(activityId: string, ownerToken: string): Promise<Department[]> {
  return callRpc('list_departments', { p_activity: activityId, p_owner: ownerToken })
}

/** 4. 新建或更新任务（含提交项） */
export function upsertTask(input: TaskDraftInput, ownerToken: string): Promise<Task> {
  return callRpc('upsert_task', { p_task: input, p_owner: ownerToken })
}

/** 5. 删除任务 */
export function deleteTask(taskId: string, ownerToken: string): Promise<{ ok: boolean }> {
  return callRpc('delete_task', { p_task: taskId, p_owner: ownerToken })
}

/** 6. 为任务签发参与者链接 token；旧值立即失效 */
export function issueTaskToken(taskId: string, ownerToken: string): Promise<{ task_token: string }> {
  return callRpc('issue_task_token', { p_task: taskId, p_owner: ownerToken })
}

/** 7. 参与者按 token 读取任务与已有提交 */
export function getTaskByToken(taskToken: string): Promise<TaskDetail> {
  return callRpc('get_task_by_token', { p_token: taskToken })
}

/** 8. 提交某个提交项 */
export function submitField(input: {
  task_token: string
  field_id: string
  value_text?: string | null
  file_url?: string | null
}): Promise<TaskSubmission> {
  return callRpc('submit_field', input)
}

/** 9. 保存草稿 */
export function saveDraft(input: {
  task_token: string
  field_id: string
  value_text?: string | null
  file_url?: string | null
}): Promise<{ ok: boolean }> {
  return callRpc('save_draft', input)
}

/** 10. 按人聚合的待交清单 */
export function nudgeList(activityId: string, ownerToken: string): Promise<NudgeEntry[]> {
  return callRpc('nudge_list', { p_activity: activityId, p_owner: ownerToken })
}

/** 11. 导出矩阵行 */
export function exportRows(activityId: string, ownerToken: string): Promise<ExportRow[]> {
  return callRpc('export_rows', { p_activity: activityId, p_owner: ownerToken })
}

/** 12. 复制活动骨架，清空提交 */
export function cloneActivity(activityId: string, ownerToken: string): Promise<{ activity_id: string }> {
  return callRpc('clone_activity', { p_activity: activityId, p_owner: ownerToken })
}
