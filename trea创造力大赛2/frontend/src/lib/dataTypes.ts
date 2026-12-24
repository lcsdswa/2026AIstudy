/**
 * 数据层模型：字段与 supabase/migrations/001_init.sql 一一对应，
 * 仅做 camelCase 命名，页面只依赖这里的类型，不直接感知存储实现。
 */

export type ActivityKind = 'gala' | 'contest' | 'recruit' | 'lecture' | 'practice'
export type ActivityStatus = 'active' | 'archived'
export type TaskStatus = 'open' | 'submitted' | 'done' | 'cancelled'
export type FieldType = 'text' | 'longtext' | 'file' | 'link'
export type SubmissionStatus = 'draft' | 'submitted' | 'approved' | 'rejected'

/** 登录账号：由数据库名单决定谁可以使用 */
export interface AppUser {
  id: string
  name: string
  studentId: string
}

/** AI 小助手对话消息 */
export interface AiChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface AiChatReply {
  reply: string
  /** 是否配置了模型 API */
  configured: boolean
  /** 模型不可用时是否退回本地任务分析 */
  fallback?: boolean
}

export type AppMessageType = 'upload' | 'rejected' | 'accepted'

/** 写入某个账号的数据：负责人收到上传提醒，参与者收到退回/通过通知 */
export interface AppMessage {
  id: string
  userId: string
  activityId: string
  activityTitle: string
  taskId: string
  taskTitle: string
  type: AppMessageType
  title: string
  body: string | null
  createdAt: string
  readAt: string | null
}

/** 参与者首页的「我的分工」 */
export interface MyTask {
  id: string
  activityId: string
  activityTitle: string
  activityEnded: boolean
  departmentName: string | null
  title: string
  dueAt: string | null
  status: TaskStatus
  reviewNote: string | null
  reviewedAt: string | null
  attachmentCount: number
  done: number
  total: number
}

export interface Activity {
  id: string
  title: string
  kind: ActivityKind
  startsAt: string | null
  endsAt: string | null
  /** 新建活动时填写的特殊要求，未填为 null */
  note?: string | null
  ownerToken: string
  /** 创建者在数据库中的账号；历史活动可能为空 */
  ownerUserId?: string | null
  /** 创建者姓名：建立活动的人就是总负责人 */
  ownerName?: string | null
  status: ActivityStatus
  archivedAt: string | null
  createdAt: string
  /** 参与者通过分享链接添加到自己列表的活动，只读 */
  imported?: boolean
}

export interface Department {
  id: string
  activityId: string
  name: string
  sort: number
  /** 该部门人数，组织者建活动时填写；未填为 null */
  headcount?: number | null
}

/** 参与者上传的材料：本地演示版直接存 dataUrl */
export interface TaskAttachment {
  id: string
  taskId: string
  name: string
  mime: string
  size: number
  dataUrl: string
  uploadedAt: string
}

export interface Task {
  id: string
  activityId: string
  departmentId: string | null
  seq: number
  title: string
  assigneeName: string | null
  /** 一条分工可以有多个负责人；assigneeName 为展示用的合并文本 */
  assigneeNames?: string[]
  assigneeContact: string | null
  dueAt: string | null
  status: TaskStatus
  taskToken: string | null
  nudgeCount: number
  /** 参与者上传的材料 */
  attachments?: TaskAttachment[]
  /** 总负责人驳回时填写的原因 */
  reviewNote?: string | null
  /** 参与者提交材料时附带的说明 */
  submitNote?: string | null
  /** 最近一次验收或驳回的时间 */
  reviewedAt?: string | null
}

/** 任务带上派生进度：done / total 由 active 提交项与提交状态算出 */
export interface TaskWithProgress extends Task {
  done: number
  total: number
}

export interface TaskField {
  id: string
  taskId: string
  label: string
  type: FieldType
  required: boolean
  active: boolean
  sort: number
}

export interface Submission {
  id: string
  taskId: string
  fieldId: string
  valueText: string | null
  fileUrl: string | null
  status: SubmissionStatus
  submittedAt: string
}

export interface ActivityBundle {
  activity: Activity
  departments: Department[]
  tasks: TaskWithProgress[]
}

export interface TaskDetail {
  task: TaskWithProgress
  fields: TaskField[]
  submissions: Submission[]
}

/** 总负责人的待处理消息：参与者上传了材料，等待验收 */
export interface OwnerMessage {
  id: string
  activityId: string
  activityTitle: string
  taskId: string
  taskTitle: string
  assigneeName: string | null
  attachmentCount: number
  latestUploadAt: string
}

export interface ActivityStats {
  done: number
  total: number
  unassigned: number
  late: number
}

export interface ActivitySummary {
  id: string
  title: string
  ownerUserId?: string | null
  status: ActivityStatus
  startsAt: string | null
  endsAt: string | null
  archivedAt: string | null
  stats: ActivityStats
}

export interface TaskDraftInput {
  id?: string
  activityId: string
  departmentId?: string | null
  title: string
  assigneeName?: string | null
  assigneeNames?: string[]
  assigneeContact?: string | null
  dueAt?: string | null
  fields?: { label: string; type: FieldType; required?: boolean }[]
}

export interface CreateActivityInput {
  title: string
  kind: ActivityKind
  startsAt?: string | null
  endsAt?: string | null
  note?: string | null
  /** 组织者自行填写的参与部门；省略时用默认五个部门 */
  departments?: { name: string; headcount: number | null }[]
}

/** 总负责人修改已发布活动：只提交需要变更的字段 */
export interface UpdateActivityInput {
  activityId: string
  title?: string
  kind?: ActivityKind
  startsAt?: string | null
  endsAt?: string | null
  note?: string | null
  departments?: { id?: string; name: string; headcount: number | null }[]
}

/** 参与者通过分享链接把活动添加到自己的列表 */
export interface ImportActivityInput {
  sourceActivityId?: string
  title: string
  kind: ActivityKind
  startsAt: string | null
  endsAt: string | null
  note: string | null
  departments: { name: string; headcount: number | null }[]
  tasks?: { title: string; departmentIndex: number | null; assigneeNames: string[] }[]
}

export interface SubmitFieldInput {
  taskToken: string
  fieldId: string
  valueText?: string | null
  fileUrl?: string | null
}

/** 参与者通过提交链接上传材料 */
export interface AddTaskAttachmentInput {
  taskToken: string
  name: string
  mime: string
  size: number
  dataUrl: string
}

/** 任务完成：已验收，或所有 active 字段都有 status 为 approved 或 submitted 的提交 */
export function isTaskComplete(task: Pick<TaskWithProgress, 'status' | 'done' | 'total'>): boolean {
  if (task.status === 'cancelled') return false
  if (task.status === 'done') return true
  return task.total > 0 && task.done >= task.total
}

/** 未认领：assigneeName 为空 */
export function isTaskUnassigned(task: Pick<Task, 'assigneeName'>): boolean {
  return task.assigneeName === null
}

/** 逾期：截止时间早于现在，且任务未完成 */
export function isTaskLate(
  task: Pick<TaskWithProgress, 'status' | 'done' | 'total' | 'dueAt'>,
  now: number = Date.now(),
): boolean {
  if (isTaskComplete(task) || task.dueAt === null) return false
  const time = new Date(task.dueAt).getTime()
  return !Number.isNaN(time) && time < now
}

/** 详情、归档与首页共用的派生口径，避免各页面自行统计 */
export function summarizeTasks(tasks: TaskWithProgress[], now: number = Date.now()): ActivityStats {
  const visible = tasks.filter((task) => task.status !== 'cancelled')
  let done = 0
  let unassigned = 0
  let late = 0

  for (const task of visible) {
    if (isTaskComplete(task)) done += 1
    if (isTaskUnassigned(task)) unassigned += 1
    if (isTaskLate(task, now)) late += 1
  }

  return { done, total: visible.length, unassigned, late }
}
