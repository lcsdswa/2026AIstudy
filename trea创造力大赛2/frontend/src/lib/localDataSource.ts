import type { DataSource } from './dataSource'
import { clearSessionToken, readSessionToken } from './session'
import {
  summarizeTasks,
  type Activity,
  type ActivityBundle,
  type ActivitySummary,
  type AddTaskAttachmentInput,
  type AiChatMessage,
  type AiChatReply,
  type AppMessage,
  type AppMessageType,
  type AppUser,
  type CreateActivityInput,
  type Department,
  type ImportActivityInput,
  type MyTask,
  type OwnerMessage,
  type Submission,
  type SubmitFieldInput,
  type Task,
  type TaskAttachment,
  type TaskDetail,
  type TaskDraftInput,
  type TaskField,
  type TaskWithProgress,
  type UpdateActivityInput,
} from './dataTypes'

const DB_KEY = 'paihuo:db:v4'
const OWNER_KEY_PREFIX = 'paihuo:owner:'
const CLEANUP_KEY = 'paihuo:cleanup:v4'

/** 本地演示版把文件转成 dataUrl 存 localStorage，需要限制体积 */
const MAX_ATTACHMENT_BYTES = 1.5 * 1024 * 1024
const MAX_ATTACHMENTS = 3

const DEFAULT_DEPARTMENTS = ['策划组', '宣传组', '外联组', '后勤组', '节目组']

interface LocalSession {
  token: string
  userId: string
  expiresAt: string
}

interface LocalDb {
  activities: Activity[]
  departments: Department[]
  tasks: Task[]
  fields: TaskField[]
  submissions: Submission[]
  users: AppUser[]
  sessions: LocalSession[]
  messages: AppMessage[]
}

/** 本地演示模式没有后端名单，内置两个账号方便开发调试 */
const DEMO_USERS: { name: string; studentId: string }[] = [
  { name: '演示负责人', studentId: '1001' },
  { name: '演示参与者', studentId: '1002' },
]

/** localStorage 不可用时的兜底，仅在当前标签页内存中保留 */
let fallbackDb: LocalDb | null = null
let storageBroken = false

function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function roundTrip<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function isLocalDb(value: unknown): value is LocalDb {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    Array.isArray(candidate.activities) &&
    Array.isArray(candidate.departments) &&
    Array.isArray(candidate.tasks) &&
    Array.isArray(candidate.fields) &&
    Array.isArray(candidate.submissions)
  )
}

function writeOwnerToken(activityId: string, token: string): void {
  try {
    window.localStorage.setItem(`${OWNER_KEY_PREFIX}${activityId}`, token)
  } catch {
    // localStorage 不可用时保持内存态，主流程不中断
  }
}

function removeOwnerToken(activityId: string): void {
  try {
    window.localStorage.removeItem(`${OWNER_KEY_PREFIX}${activityId}`)
  } catch {
    // 忽略存储异常
  }
}

function localOwnerToken(activityId: string): string {
  try {
    return window.localStorage.getItem(`${OWNER_KEY_PREFIX}${activityId}`) ?? ''
  } catch {
    return ''
  }
}

/** 一次性清空旧版本的全部活动数据与负责人凭据 */
function cleanupLegacyStorage(): void {
  try {
    if (window.localStorage.getItem(CLEANUP_KEY) !== null) return
    const staleKeys: string[] = []
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index)
      if (key === null) continue
      if (key.startsWith(OWNER_KEY_PREFIX)) staleKeys.push(key)
      else if (key.startsWith('paihuo:db:') && key !== DB_KEY) staleKeys.push(key)
    }
    staleKeys.forEach((key) => window.localStorage.removeItem(key))
    window.localStorage.setItem(CLEANUP_KEY, '1')
  } catch {
    // 存储不可用时忽略
  }
}

function persist(db: LocalDb): void {
  fallbackDb = db
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db))
    storageBroken = false
  } catch {
    // 写入失败时降级到内存态
    storageBroken = true
  }
}

/** 上传附件时不能静默失败，否则用户以为传上去了 */
function persistStrict(db: LocalDb): void {
  fallbackDb = db
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db))
    storageBroken = false
  } catch {
    storageBroken = true
    throw new Error('文件太大，本地存不下，换小一点再试')
  }
}

function emptyDb(): LocalDb {
  return {
    activities: [],
    departments: [],
    tasks: [],
    fields: [],
    submissions: [],
    users: [],
    sessions: [],
    messages: [],
  }
}

/** 旧版本没有账号、消息等字段，读取时补齐 */
function normalizeDb(db: LocalDb): boolean {
  let changed = false
  if (!Array.isArray(db.users)) {
    db.users = []
    changed = true
  }
  if (!Array.isArray(db.sessions)) {
    db.sessions = []
    changed = true
  }
  if (!Array.isArray(db.messages)) {
    db.messages = []
    changed = true
  }
  for (const demo of DEMO_USERS) {
    if (db.users.some((user) => user.studentId === demo.studentId)) continue
    db.users.push({ id: newId(), name: demo.name, studentId: demo.studentId })
    changed = true
  }
  return changed
}

function readDb(): LocalDb {
  cleanupLegacyStorage()

  if (storageBroken && fallbackDb !== null) return fallbackDb

  try {
    const raw = window.localStorage.getItem(DB_KEY)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (isLocalDb(parsed)) {
        const normalized = normalizeDb(parsed)
        // 旧版“整场验收”会提前归档；未到结束时间的活动恢复为进行中
        let restored = normalized
        for (const activity of parsed.activities) {
          if (
            activity.status === 'archived' &&
            activity.archivedAt !== null &&
            activity.endsAt !== null &&
            new Date(activity.endsAt).getTime() > Date.now()
          ) {
            activity.status = 'active'
            activity.archivedAt = null
            restored = true
          }
        }
        storageBroken = false
        if (restored) persist(parsed)
        return parsed
      }
    }
  } catch {
    return fallbackDb ?? emptyDb()
  }

  // 首次访问就是空库：不写入任何演示数据
  const empty = emptyDb()
  normalizeDb(empty)
  fallbackDb = empty
  return empty
}

function normName(value: string | null | undefined): string {
  return String(value ?? '').replace(/[\s\u200B-\u200D\uFEFF]/g, '')
}

function sessionUser(db: LocalDb): AppUser | null {
  const token = readSessionToken()
  if (token === '') return null
  const session = db.sessions.find((item) => item.token === token)
  if (!session) return null
  if (new Date(session.expiresAt).getTime() <= Date.now()) return null
  return db.users.find((user) => user.id === session.userId) ?? null
}

function requireSessionUser(db: LocalDb): AppUser {
  const user = sessionUser(db)
  if (!user) throw new Error('请先登录')
  return user
}

function taskNames(task: Task): string[] {
  if (Array.isArray(task.assigneeNames) && task.assigneeNames.length > 0) {
    return task.assigneeNames.map(normName).filter((name) => name !== '')
  }
  return String(task.assigneeName ?? '')
    .split(/[、,，]/)
    .map(normName)
    .filter((name) => name !== '')
}

function isTaskAssignee(task: Task, user: AppUser): boolean {
  return taskNames(task).includes(normName(user.name))
}

function requireReadableActivity(db: LocalDb, activityId: string): Activity {
  const activity = db.activities.find((item) => item.id === activityId)
  if (!activity) throw new Error('活动不存在')
  return activity
}

/** 写入：活动创建者账号，或历史活动本机保存的 ownerToken */
function requireOwnerActivity(db: LocalDb, activityId: string, ownerToken: string): Activity {
  const activity = requireReadableActivity(db, activityId)
  const user = sessionUser(db)
  const byUser = Boolean(user && activity.ownerUserId != null && activity.ownerUserId === user.id)
  const byToken = ownerToken !== '' && activity.ownerToken === ownerToken
  if (!byUser && !byToken) {
    throw new Error('只有活动总负责人可以修改')
  }
  return activity
}

function addDbMessage(
  db: LocalDb,
  userId: string,
  activity: Activity,
  task: Task,
  type: AppMessageType,
  title: string,
  body: string | null,
): void {
  db.messages.push({
    id: newId(),
    userId,
    activityId: activity.id,
    activityTitle: activity.title,
    taskId: task.id,
    taskTitle: task.title,
    type,
    title,
    body,
    createdAt: new Date().toISOString(),
    readAt: null,
  })
}

function notifyAssignees(db: LocalDb, task: Task, type: AppMessageType, title: string, body: string): void {
  const activity = db.activities.find((item) => item.id === task.activityId)
  if (!activity) return
  const seen = new Set<string>()
  for (const name of taskNames(task)) {
    for (const user of db.users) {
      if (normName(user.name) !== name || seen.has(user.id)) continue
      seen.add(user.id)
      addDbMessage(db, user.id, activity, task, type, title, body)
    }
  }
}

function notifyOwnerUpload(db: LocalDb, task: Task): void {
  const activity = db.activities.find((item) => item.id === task.activityId)
  if (!activity || activity.ownerUserId == null) return
  const existing = db.messages.find(
    (message) =>
      message.userId === activity.ownerUserId &&
      message.taskId === task.id &&
      message.type === 'upload' &&
      message.readAt === null,
  )
  const title = `${task.assigneeName ?? '参与者'} 提交了材料`
  const body = `活动「${activity.title}」· 分工「${task.title}」`
  if (existing) {
    existing.createdAt = new Date().toISOString()
    existing.title = title
    existing.body = body
    return
  }
  addDbMessage(db, activity.ownerUserId, activity, task, 'upload', title, body)
}

/** 验收与驳回：参与者加入的活动（imported）不可操作 */
function requireReviewableTask(
  db: LocalDb,
  taskId: string,
  activityId: string,
  ownerToken: string,
): Task {
  const activity = requireOwnerActivity(db, activityId, ownerToken)
  if (activity.imported === true) {
    throw new Error('只有活动总负责人可以验收')
  }
  const task = db.tasks.find((item) => item.id === taskId && item.activityId === activityId)
  if (!task) throw new Error('分工不存在')
  return task
}

function requireMyTask(db: LocalDb, taskId: string, user: AppUser): Task {
  const task = db.tasks.find((item) => item.id === taskId)
  if (!task || !isTaskAssignee(task, user)) throw new Error('这项分工不属于你')
  return task
}

function progressFor(db: LocalDb, taskId: string): { done: number; total: number } {
  const activeFields = db.fields.filter((field) => field.taskId === taskId && field.active)
  const done = activeFields.filter((field) =>
    db.submissions.some(
      (submission) =>
        submission.taskId === taskId &&
        submission.fieldId === field.id &&
        (submission.status === 'submitted' || submission.status === 'approved'),
    ),
  ).length
  return { done, total: activeFields.length }
}

function withProgress(db: LocalDb, task: Task): TaskWithProgress {
  return { ...task, ...progressFor(db, task.id) }
}

function normalizeDepartmentId(db: LocalDb, activityId: string, departmentId: string | null | undefined): string | null {
  if (!departmentId) return null
  const department = db.departments.find((item) => item.id === departmentId && item.activityId === activityId)
  return department ? department.id : null
}

function makeTask(db: LocalDb, activityId: string, input: TaskDraftInput): Task {
  const maxSeq = db.tasks
    .filter((task) => task.activityId === activityId)
    .reduce((max, task) => Math.max(max, task.seq), 0)

  const assigneeNames = normalizeAssignees(input)
  const task: Task = {
    id: newId(),
    activityId,
    departmentId: normalizeDepartmentId(db, activityId, input.departmentId),
    seq: maxSeq + 1,
    title: input.title,
    assigneeName: assigneeNames.length > 0 ? assigneeNames.join('、') : null,
    assigneeNames,
    assigneeContact: input.assigneeContact ?? null,
    dueAt: input.dueAt ?? null,
    status: 'open',
    taskToken: null,
    nudgeCount: 0,
  }

  db.tasks.push(task)
  return task
}

function updateTask(db: LocalDb, activityId: string, task: Task, input: TaskDraftInput): Task {
  const assigneeNames = normalizeAssignees(input)
  task.departmentId = normalizeDepartmentId(db, activityId, input.departmentId)
  task.title = input.title
  task.assigneeNames = assigneeNames
  task.assigneeName = assigneeNames.length > 0 ? assigneeNames.join('、') : null
  task.assigneeContact = input.assigneeContact ?? null
  task.dueAt = input.dueAt ?? null
  return task
}

/** 负责人统一成去重后的姓名数组；只给单个 assigneeName 时也能落库 */
function normalizeAssignees(input: TaskDraftInput): string[] {
  const source = input.assigneeNames && input.assigneeNames.length > 0
    ? input.assigneeNames
    : input.assigneeName
      ? [input.assigneeName]
      : []
  const names = source.map((name) => name.trim()).filter((name) => name !== '')
  return Array.from(new Set(names))
}

function appendFields(db: LocalDb, taskId: string, fields: TaskDraftInput['fields']): void {
  if (!fields) return
  const existingCount = db.fields.filter((field) => field.taskId === taskId).length
  fields.forEach((field, index) => {
    db.fields.push({
      id: newId(),
      taskId,
      label: field.label,
      type: field.type,
      required: field.required ?? true,
      active: true,
      sort: existingCount + index + 1,
    })
  })
}

function findTaskByToken(db: LocalDb, taskToken: string): Task {
  const task = db.tasks.find((item) => item.taskToken !== null && item.taskToken === taskToken)
  if (!task) throw new Error('这个链接已经失效')
  return task
}

function submitFieldToTask(
  db: LocalDb,
  task: Task,
  fieldId: string,
  valueText: string | null,
  fileUrl: string | null,
): Submission {
  const field = db.fields.find((item) => item.id === fieldId && item.taskId === task.id && item.active)
  if (!field) throw new Error('提交项不存在')

  let submission = db.submissions.find(
    (item) => item.taskId === task.id && item.fieldId === field.id,
  )
  if (submission) {
    submission.valueText = valueText
    submission.fileUrl = fileUrl
    submission.status = 'submitted'
    submission.submittedAt = new Date().toISOString()
  } else {
    submission = {
      id: newId(),
      taskId: task.id,
      fieldId: field.id,
      valueText,
      fileUrl,
      status: 'submitted',
      submittedAt: new Date().toISOString(),
    }
    db.submissions.push(submission)
  }

  if (task.status === 'open') task.status = 'submitted'
  return submission
}

function addAttachmentToTask(
  db: LocalDb,
  task: Task,
  input: { name: string; mime: string; size: number; dataUrl: string },
): TaskAttachment {
  if (task.status === 'done') throw new Error('这项已经验收，不能再上传')
  if (input.size > MAX_ATTACHMENT_BYTES) throw new Error('单个文件不要超过 1.5MB')

  const current = task.attachments ?? []
  if (current.length >= MAX_ATTACHMENTS) throw new Error(`最多上传 ${MAX_ATTACHMENTS} 个文件`)
  if (input.dataUrl === '') throw new Error('文件读取失败，请重试')

  const attachment: TaskAttachment = {
    id: newId(),
    taskId: task.id,
    name: input.name,
    mime: input.mime,
    size: input.size,
    dataUrl: input.dataUrl,
    uploadedAt: new Date().toISOString(),
  }

  const previousAttachments = [...current]
  const previousStatus = task.status
  const previousNote = task.reviewNote
  const previousReviewedAt = task.reviewedAt
  task.attachments = [...previousAttachments, attachment]
  if (task.status === 'open') task.status = 'submitted'
  // 重新上传即视为已按驳回意见修改，清掉旧的驳回信息
  task.reviewNote = null
  task.reviewedAt = null

  try {
    persistStrict(db)
  } catch (error) {
    task.attachments = previousAttachments
    task.status = previousStatus
    task.reviewNote = previousNote
    task.reviewedAt = previousReviewedAt
    throw error
  }

  notifyOwnerUpload(db, task)
  persist(db)
  return attachment
}

function removeAttachmentFromTask(db: LocalDb, task: Task, attachmentId: string): void {
  if (task.status === 'done') throw new Error('这项已经验收，不能再修改')
  task.attachments = (task.attachments ?? []).filter((attachment) => attachment.id !== attachmentId)
  persist(db)
}

export const localDataSource: DataSource = {
  async login(name: string, studentId: string): Promise<{ token: string; user: AppUser }> {
    const db = readDb()
    const byId = db.users.find((item) => item.studentId === studentId.replace(/\s+/g, ''))
    if (!byId) throw new Error('学号不在可使用名单中，请联系活动负责人')
    if (normName(byId.name) !== normName(name)) {
      throw new Error('姓名与学号不匹配，请检查是否填反或输错')
    }
    const user = byId

    db.sessions = db.sessions.filter((session) => new Date(session.expiresAt).getTime() > Date.now())
    const token = `local-session-${newId()}`
    db.sessions.push({
      token,
      userId: user.id,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    })
    persist(db)
    return { token, user: roundTrip(user) }
  },

  async register(name: string, studentId: string): Promise<{ token: string; user: AppUser }> {
    const db = readDb()
    const trimmedName = name.trim()
    const id = studentId.replace(/\s+/g, '')
    if (!/^[0-9A-Za-z_-]{4,20}$/.test(id)) {
      throw new Error('学号需为 4-20 位字母、数字、下划线或短横线')
    }
    if (db.users.some((item) => item.studentId === id)) {
      throw new Error('这个学号已经注册过，请直接登录')
    }
    db.users.push({ id: newId(), name: trimmedName, studentId: id })
    persist(db)
    return localDataSource.login(trimmedName, id)
  },

  async me(token: string): Promise<AppUser> {
    const db = readDb()
    const session = db.sessions.find((item) => item.token === token)
    if (!session || new Date(session.expiresAt).getTime() <= Date.now()) {
      throw new Error('登录已失效，请重新登录')
    }
    const user = db.users.find((item) => item.id === session.userId)
    if (!user) throw new Error('登录已失效，请重新登录')
    return roundTrip(user)
  },

  async logout(token: string): Promise<{ ok: boolean }> {
    const db = readDb()
    db.sessions = db.sessions.filter((session) => session.token !== token)
    persist(db)
    clearSessionToken()
    return { ok: true }
  },

  async listMessages(): Promise<AppMessage[]> {
    const db = readDb()
    const user = requireSessionUser(db)
    return roundTrip(
      db.messages
        .filter((message) => message.userId === user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    )
  },

  async markMessagesRead(messageIds?: string[]): Promise<{ ok: boolean }> {
    const db = readDb()
    const user = requireSessionUser(db)
    const ids = messageIds ? new Set(messageIds) : null
    const readAt = new Date().toISOString()
    for (const message of db.messages) {
      if (message.userId !== user.id || message.readAt !== null) continue
      if (ids !== null && !ids.has(message.id)) continue
      message.readAt = readAt
    }
    persist(db)
    return { ok: true }
  },

  async aiChat(message: string, _history: AiChatMessage[]): Promise<AiChatReply> {
    const db = readDb()
    const user = requireSessionUser(db)
    const tasks = db.tasks
      .filter((task) => task.status !== 'cancelled' && isTaskAssignee(task, user))
      .map((task) => {
        const activity = db.activities.find((item) => item.id === task.activityId)
        const fields = db.fields.filter((field) => field.taskId === task.id && field.active)
        const submissions = db.submissions.filter((submission) => submission.taskId === task.id)
        const pendingFields = fields
          .filter(
            (field) =>
              !submissions.some(
                (submission) =>
                  submission.fieldId === field.id &&
                  (submission.status === 'submitted' || submission.status === 'approved'),
              ),
          )
          .map((field) => field.label)
        const progress = progressFor(db, task.id)
        return {
          title: task.title,
          activity: activity ? activity.title : '',
          status: task.status,
          reviewNote: task.reviewNote ?? null,
          pendingFields,
          done: progress.done,
          total: progress.total,
          dueAt: task.dueAt,
        }
      })

    if (tasks.length === 0) {
      return {
        reply: '当前没有分配到你名下的分工。登录后如果有新的分工，这里会自动读取。',
        configured: false,
        fallback: true,
      }
    }

    const lines = [`我是 AI 小助手（本地演示模式）。你当前有 ${tasks.length} 项分工：`]
    for (const task of tasks) {
      const status =
        task.status === 'done'
          ? '已通过'
          : task.reviewNote
            ? '已退回'
            : task.status === 'submitted'
              ? '待验收'
              : '待提交'
      lines.push(
        `- ${task.title}（${task.activity}）：${status}，进度 ${task.done}/${task.total}`,
      )
      if (task.reviewNote) lines.push(`  退回原因：${task.reviewNote}`)
      if (task.pendingFields.length > 0) lines.push(`  还需提交：${task.pendingFields.join('、')}`)
    }
    lines.push('')
    lines.push(
      /退回|驳回|原因/.test(message)
        ? '先按退回原因修改，再重新提交材料。'
        : '建议先补齐待提交材料，再确认截止时间；已退回的任务优先处理。',
    )
    return { reply: lines.join('\n'), configured: false, fallback: true }
  },

  async listMyTasks(): Promise<MyTask[]> {
    const db = readDb()
    const user = requireSessionUser(db)
    const current = Date.now()
    return roundTrip(
      db.tasks
        .filter((task) => task.status !== 'cancelled' && isTaskAssignee(task, user))
        .map((task) => {
          const activity = db.activities.find((item) => item.id === task.activityId)
          const department = db.departments.find((item) => item.id === task.departmentId)
          const p = progressFor(db, task.id)
          const ended = Boolean(
            activity &&
              (activity.status === 'archived' ||
                (activity.endsAt !== null && new Date(activity.endsAt).getTime() <= current)),
          )
          return {
            id: task.id,
            activityId: task.activityId,
            activityTitle: activity ? activity.title : '',
            activityEnded: ended,
            departmentName: department ? department.name : null,
            title: task.title,
            dueAt: task.dueAt,
            status: task.status,
            reviewNote: task.reviewNote ?? null,
            reviewedAt: task.reviewedAt ?? null,
            attachmentCount: (task.attachments ?? []).length,
            done: p.done,
            total: p.total,
          }
        })
        .sort((a, b) => {
          const aRejected = a.reviewNote ? 0 : 1
          const bRejected = b.reviewNote ? 0 : 1
          if (aRejected !== bRejected) return aRejected - bRejected
          return String(a.dueAt ?? '9999').localeCompare(String(b.dueAt ?? '9999'))
        }),
    )
  },

  async getMyTask(taskId: string): Promise<TaskDetail> {
    const db = readDb()
    const user = requireSessionUser(db)
    const task = requireMyTask(db, taskId, user)
    const fields = db.fields
      .filter((field) => field.taskId === task.id && field.active)
      .sort((a, b) => a.sort - b.sort)
    const submissions = db.submissions.filter((submission) => submission.taskId === task.id)
    return roundTrip({ task: withProgress(db, task), fields, submissions })
  },

  async submitMyField(
    taskId: string,
    fieldId: string,
    valueText: string | null,
    fileUrl: string | null,
  ): Promise<Submission> {
    const db = readDb()
    const user = requireSessionUser(db)
    const task = requireMyTask(db, taskId, user)
    const submission = submitFieldToTask(db, task, fieldId, valueText, fileUrl)
    persist(db)
    return roundTrip(submission)
  },

  async addMyTaskAttachment(
    taskId: string,
    input: { name: string; mime: string; size: number; dataUrl: string },
  ): Promise<TaskAttachment> {
    const db = readDb()
    const user = requireSessionUser(db)
    const task = requireMyTask(db, taskId, user)
    return roundTrip(addAttachmentToTask(db, task, input))
  },

  async removeMyTaskAttachment(taskId: string, attachmentId: string): Promise<{ ok: boolean }> {
    const db = readDb()
    const user = requireSessionUser(db)
    const task = requireMyTask(db, taskId, user)
    removeAttachmentFromTask(db, task, attachmentId)
    return { ok: true }
  },

  async updateMyTaskNote(taskId: string, note: string): Promise<{ submitNote: string | null }> {
    const db = readDb()
    const user = requireSessionUser(db)
    const task = requireMyTask(db, taskId, user)
    const trimmed = note.trim()
    if (trimmed.length > 500) throw new Error('说明不要超过 500 字')
    task.submitNote = trimmed === '' ? null : trimmed
    persist(db)
    return { submitNote: task.submitNote ?? null }
  },

  async createActivity(input: CreateActivityInput): Promise<{ activity: Activity; ownerToken: string }> {
    const db = readDb()
    const startsAt = input.startsAt ?? null
    const endsAt = input.endsAt ?? null
    if (startsAt !== null && endsAt !== null && new Date(endsAt) <= new Date(startsAt)) {
      throw new Error('结束时间要晚于开始时间')
    }
    if (startsAt !== null && new Date(startsAt).getTime() < Date.now()) {
      throw new Error('开始时间不能早于现在')
    }
    if ((input.departments ?? []).some((item) => item.headcount !== null && item.headcount < 1)) {
      throw new Error('部门人数要大于 0')
    }

    const user = sessionUser(db)
    const activity: Activity = {
      id: newId(),
      title: input.title,
      kind: input.kind,
      startsAt,
      endsAt,
      note: input.note ?? null,
      ownerToken: `local-owner-${newId()}`,
      ownerUserId: user ? user.id : null,
      ownerName: user ? user.name : null,
      status: 'active',
      archivedAt: null,
      createdAt: new Date().toISOString(),
    }

    db.activities.push(activity)
    const departmentInputs =
      input.departments && input.departments.length > 0
        ? input.departments
        : DEFAULT_DEPARTMENTS.map((name) => ({ name, headcount: null }))
    departmentInputs.forEach((item, index) => {
      db.departments.push({
        id: newId(),
        activityId: activity.id,
        name: item.name,
        sort: index + 1,
        headcount: item.headcount,
      })
    })
    persist(db)
    writeOwnerToken(activity.id, activity.ownerToken)

    return { activity: roundTrip(activity), ownerToken: activity.ownerToken }
  },

  async updateActivity(input: UpdateActivityInput, ownerToken: string): Promise<Activity> {
    const db = readDb()
    const activity = requireOwnerActivity(db, input.activityId, ownerToken)

    const startsAt = input.startsAt !== undefined ? input.startsAt : activity.startsAt
    const endsAt = input.endsAt !== undefined ? input.endsAt : activity.endsAt
    if (startsAt !== null && endsAt !== null && new Date(endsAt) <= new Date(startsAt)) {
      throw new Error('结束时间要晚于开始时间')
    }
    if (
      input.startsAt !== undefined &&
      input.startsAt !== null &&
      new Date(input.startsAt).getTime() < Date.now() &&
      !(activity.startsAt !== null && new Date(activity.startsAt).getTime() < Date.now())
    ) {
      throw new Error('开始时间不能早于现在')
    }
    if (input.departments !== undefined && input.departments.some((item) => item.headcount !== null && item.headcount < 1)) {
      throw new Error('部门人数要大于 0')
    }

    if (input.title !== undefined) activity.title = input.title
    if (input.kind !== undefined) activity.kind = input.kind
    if (input.startsAt !== undefined) activity.startsAt = input.startsAt
    if (input.endsAt !== undefined) activity.endsAt = input.endsAt
    if (input.note !== undefined) activity.note = input.note
    if (input.departments !== undefined) {
      const keptIds = new Set(
        input.departments
          .map((item) => item.id)
          .filter((id): id is string => id !== undefined && id !== ''),
      )
      const removedIds = db.departments
        .filter((department) => department.activityId === input.activityId && !keptIds.has(department.id))
        .map((department) => department.id)

      if (removedIds.length > 0) {
        const removedTaskIds = new Set(
          db.tasks
            .filter((task) => task.departmentId !== null && removedIds.includes(task.departmentId))
            .map((task) => task.id),
        )
        db.tasks = db.tasks.filter((task) => !removedTaskIds.has(task.id))
        db.fields = db.fields.filter((field) => !removedTaskIds.has(field.taskId))
        db.submissions = db.submissions.filter((submission) => !removedTaskIds.has(submission.taskId))
        db.departments = db.departments.filter((department) => !removedIds.includes(department.id))
      }

      input.departments.forEach((item, index) => {
        if (item.id !== undefined && item.id !== '') {
          const department = db.departments.find(
            (candidate) => candidate.id === item.id && candidate.activityId === input.activityId,
          )
          if (!department) return
          department.name = item.name
          department.headcount = item.headcount
          department.sort = index + 1
          return
        }
        db.departments.push({
          id: newId(),
          activityId: input.activityId,
          name: item.name,
          sort: index + 1,
          headcount: item.headcount,
        })
      })
    }

    persist(db)
    return roundTrip(activity)
  },

  async deleteActivity(activityId: string, ownerToken: string): Promise<{ ok: boolean }> {
    const db = readDb()
    const activity = requireOwnerActivity(db, activityId, ownerToken)
    const ended =
      activity.status === 'archived' ||
      (activity.endsAt !== null && new Date(activity.endsAt).getTime() <= Date.now())
    if (ended) throw new Error('活动已结束，不能删除')

    const taskIds = db.tasks
      .filter((task) => task.activityId === activityId)
      .map((task) => task.id)
    const fieldIds = db.fields
      .filter((field) => taskIds.includes(field.taskId))
      .map((field) => field.id)

    db.activities = db.activities.filter((item) => item.id !== activityId)
    db.departments = db.departments.filter((item) => item.activityId !== activityId)
    db.tasks = db.tasks.filter((item) => item.activityId !== activityId)
    db.fields = db.fields.filter((item) => !fieldIds.includes(item.id))
    db.submissions = db.submissions.filter(
      (item) => !taskIds.includes(item.taskId) && !fieldIds.includes(item.fieldId),
    )
    persist(db)
    removeOwnerToken(activityId)

    return { ok: true }
  },

  async acceptTask(taskId: string, activityId: string, ownerToken: string): Promise<Task> {
    const db = readDb()
    const task = requireReviewableTask(db, taskId, activityId, ownerToken)
    const activity = requireReadableActivity(db, task.activityId)
    task.status = 'done'
    task.reviewNote = null
    task.reviewedAt = new Date().toISOString()
    notifyAssignees(
      db,
      task,
      'accepted',
      `「${task.title}」已通过验收`,
      `活动「${activity.title}」的材料已验收通过。`,
    )
    persist(db)
    return roundTrip(task)
  },

  async rejectTask(taskId: string, activityId: string, ownerToken: string, note: string): Promise<Task> {
    const db = readDb()
    const task = requireReviewableTask(db, taskId, activityId, ownerToken)
    const activity = requireReadableActivity(db, task.activityId)
    const reason = note.trim()
    if (reason === '') throw new Error('请填写不通过的原因')
    task.status = 'open'
    task.reviewNote = reason
    task.reviewedAt = new Date().toISOString()
    notifyAssignees(
      db,
      task,
      'rejected',
      `「${task.title}」被退回`,
      `活动「${activity.title}」的验收未通过：${reason}`,
    )
    persist(db)
    return roundTrip(task)
  },

  async issueTaskToken(taskId: string, activityId: string, ownerToken: string): Promise<{ taskToken: string }> {
    const db = readDb()
    const task = requireReviewableTask(db, taskId, activityId, ownerToken)
    if (task.taskToken === null || task.taskToken === '') {
      task.taskToken = `local-task-${newId()}`
      persist(db)
    }
    return { taskToken: task.taskToken }
  },

  async getActivity(activityId: string, _ownerToken: string): Promise<ActivityBundle> {
    const db = readDb()
    const activity = requireReadableActivity(db, activityId)
    const departments = db.departments
      .filter((department) => department.activityId === activityId)
      .sort((a, b) => a.sort - b.sort)
    const tasks = db.tasks
      .filter((task) => task.activityId === activityId && task.status !== 'cancelled')
      .sort((a, b) => a.seq - b.seq)
      .map((task) => withProgress(db, task))

    return roundTrip({ activity, departments, tasks })
  },

  async upsertTask(input: TaskDraftInput, ownerToken: string): Promise<Task> {
    const db = readDb()
    requireOwnerActivity(db, input.activityId, ownerToken)

    let task: Task
    if (input.id) {
      const existing = db.tasks.find((item) => item.id === input.id && item.activityId === input.activityId)
      if (!existing) throw new Error('任务不存在')
      task = updateTask(db, input.activityId, existing, input)
    } else {
      task = makeTask(db, input.activityId, input)
    }

    appendFields(db, task.id, input.fields)
    persist(db)
    return roundTrip(task)
  },

  async deleteTask(taskId: string, ownerToken: string): Promise<{ ok: boolean }> {
    const db = readDb()
    const task = db.tasks.find((item) => item.id === taskId)
    if (!task) throw new Error('任务不存在')
    requireOwnerActivity(db, task.activityId, ownerToken)

    const fieldIds = new Set(db.fields.filter((field) => field.taskId === taskId).map((field) => field.id))
    db.tasks = db.tasks.filter((item) => item.id !== taskId)
    db.fields = db.fields.filter((field) => field.taskId !== taskId)
    db.submissions = db.submissions.filter(
      (submission) => submission.taskId !== taskId && !fieldIds.has(submission.fieldId),
    )
    persist(db)
    return { ok: true }
  },

  async getTaskByToken(taskToken: string): Promise<TaskDetail> {
    const db = readDb()
    const task = findTaskByToken(db, taskToken)
    const fields = db.fields
      .filter((field) => field.taskId === task.id && field.active)
      .sort((a, b) => a.sort - b.sort)
    const submissions = db.submissions.filter((submission) => submission.taskId === task.id)

    return roundTrip({ task: withProgress(db, task), fields, submissions })
  },

  async submitField(input: SubmitFieldInput): Promise<Submission> {
    const db = readDb()
    const task = findTaskByToken(db, input.taskToken)
    const submission = submitFieldToTask(
      db,
      task,
      input.fieldId,
      input.valueText ?? null,
      input.fileUrl ?? null,
    )
    persist(db)
    return roundTrip(submission)
  },

  async addTaskAttachment(input: AddTaskAttachmentInput): Promise<TaskAttachment> {
    const db = readDb()
    const task = findTaskByToken(db, input.taskToken)
    const attachment = addAttachmentToTask(db, task, input)
    return roundTrip(attachment)
  },

  async removeTaskAttachment(taskToken: string, attachmentId: string): Promise<{ ok: boolean }> {
    const db = readDb()
    const task = findTaskByToken(db, taskToken)
    removeAttachmentFromTask(db, task, attachmentId)
    return { ok: true }
  },

  async importActivity(input: ImportActivityInput): Promise<{ activityId: string }> {
    const db = readDb()

    // 自己创建的活动不能通过链接再次加入
    const owned = db.activities.find(
      (activity) =>
        activity.imported !== true &&
        localOwnerToken(activity.id) === activity.ownerToken &&
        (input.sourceActivityId !== undefined
          ? activity.id === input.sourceActivityId
          : activity.title === input.title &&
            activity.startsAt === input.startsAt &&
            activity.endsAt === input.endsAt),
    )
    if (owned) throw new Error('这是你自己创建的活动，无需加入')

    const existing = db.activities.find(
      (activity) =>
        activity.imported === true &&
        activity.title === input.title &&
        activity.startsAt === input.startsAt &&
        activity.endsAt === input.endsAt,
    )
    if (existing) return { activityId: existing.id }

    const activity: Activity = {
      id: newId(),
      title: input.title,
      kind: input.kind,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      note: input.note,
      ownerToken: `shared-${newId()}`,
      status: 'active',
      archivedAt: null,
      createdAt: new Date().toISOString(),
      imported: true,
    }
    db.activities.push(activity)
    const departmentIds: string[] = []
    input.departments.forEach((item, index) => {
      const departmentId = newId()
      departmentIds.push(departmentId)
      db.departments.push({
        id: departmentId,
        activityId: activity.id,
        name: item.name,
        sort: index + 1,
        headcount: item.headcount,
      })
    })
    ;(input.tasks ?? []).forEach((item, index) => {
      const departmentId =
        item.departmentIndex !== null &&
        item.departmentIndex >= 0 &&
        item.departmentIndex < departmentIds.length
          ? departmentIds[item.departmentIndex]
          : null
      db.tasks.push({
        id: newId(),
        activityId: activity.id,
        departmentId,
        seq: index + 1,
        title: item.title,
        assigneeName: item.assigneeNames.length > 0 ? item.assigneeNames.join('、') : null,
        assigneeNames: item.assigneeNames.length > 0 ? [...item.assigneeNames] : undefined,
        assigneeContact: null,
        dueAt: null,
        status: 'open',
        taskToken: null,
        nudgeCount: 0,
      })
    })
    persist(db)
    return { activityId: activity.id }
  },

  async listOwnerMessages(): Promise<OwnerMessage[]> {
    const db = readDb()
    const messages: OwnerMessage[] = []

    for (const activity of db.activities) {
      if (activity.imported === true) continue
      if (localOwnerToken(activity.id) !== activity.ownerToken) continue

      for (const task of db.tasks) {
        if (task.activityId !== activity.id) continue
        if (task.status !== 'submitted') continue
        const attachments = task.attachments ?? []
        if (attachments.length === 0) continue

        const latestUploadAt = attachments.reduce(
          (latest, attachment) => (attachment.uploadedAt > latest ? attachment.uploadedAt : latest),
          attachments[0].uploadedAt,
        )
        messages.push({
          id: task.id,
          activityId: activity.id,
          activityTitle: activity.title,
          taskId: task.id,
          taskTitle: task.title,
          assigneeName: task.assigneeName,
          attachmentCount: attachments.length,
          latestUploadAt,
        })
      }
    }

    return messages.sort(
      (a, b) => new Date(b.latestUploadAt).getTime() - new Date(a.latestUploadAt).getTime(),
    )
  },

  async listMyActivities(): Promise<ActivitySummary[]> {
    const db = readDb()
    const user = sessionUser(db)
    return db.activities
      .filter(
        (activity) =>
          Boolean(user && activity.ownerUserId != null && activity.ownerUserId === user.id) ||
          db.tasks.some(
            (task) =>
              task.activityId === activity.id &&
              task.status !== 'cancelled' &&
              Boolean(user && isTaskAssignee(task, user)),
          ),
      )
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
      .map((activity) => ({
        id: activity.id,
        title: activity.title,
        ownerUserId: activity.ownerUserId ?? null,
        status: activity.status,
        startsAt: activity.startsAt,
        endsAt: activity.endsAt,
        archivedAt: activity.archivedAt,
        stats: summarizeTasks(
          db.tasks
            .filter((task) => task.activityId === activity.id)
            .map((task) => withProgress(db, task)),
        ),
      }))
  },
}
