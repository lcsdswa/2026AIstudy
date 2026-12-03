import type { DataSource } from './dataSource'
import {
  summarizeTasks,
  type Activity,
  type ActivityBundle,
  type ActivitySummary,
  type CreateActivityInput,
  type Department,
  type ImportActivityInput,
  type Submission,
  type SubmitFieldInput,
  type Task,
  type TaskDetail,
  type TaskDraftInput,
  type TaskField,
  type TaskWithProgress,
  type UpdateActivityInput,
} from './dataTypes'

const DB_KEY = 'paihuo:db:v4'
const OWNER_KEY_PREFIX = 'paihuo:owner:'
const CLEANUP_KEY = 'paihuo:cleanup:v4'

const DEFAULT_DEPARTMENTS = ['策划组', '宣传组', '外联组', '后勤组', '节目组']

interface LocalDb {
  activities: Activity[]
  departments: Department[]
  tasks: Task[]
  fields: TaskField[]
  submissions: Submission[]
}

let memoryDb: LocalDb | null = null

function newId(): string {
  return crypto.randomUUID()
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
  memoryDb = db
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch {
    // 写入失败时静默降级到内存态
  }
}

function emptyDb(): LocalDb {
  return { activities: [], departments: [], tasks: [], fields: [], submissions: [] }
}

function readDb(): LocalDb {
  cleanupLegacyStorage()
  if (memoryDb !== null) return memoryDb

  try {
    const raw = window.localStorage.getItem(DB_KEY)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (isLocalDb(parsed)) {
        // 旧版“整场验收”会提前归档；未到结束时间的活动恢复为进行中
        let restored = false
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
        memoryDb = parsed
        if (restored) persist(parsed)
        return parsed
      }
    }
  } catch {
    // 数据损坏或浏览器禁用存储时按空库处理
  }

  // 首次访问就是空库：不写入任何演示数据
  const empty = emptyDb()
  memoryDb = empty
  return empty
}

function requireReadableActivity(db: LocalDb, activityId: string): Activity {
  const activity = db.activities.find((item) => item.id === activityId)
  if (!activity) throw new Error('活动不存在')
  return activity
}

/** 写入：必须是本机创建活动时保存了 ownerToken 的总负责人 */
function requireOwnerActivity(db: LocalDb, activityId: string, ownerToken: string): Activity {
  const activity = requireReadableActivity(db, activityId)
  if (ownerToken === '' || activity.ownerToken !== ownerToken) {
    throw new Error('只有活动总负责人可以修改')
  }
  return activity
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

export const localDataSource: DataSource = {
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

    const activity: Activity = {
      id: newId(),
      title: input.title,
      kind: input.kind,
      startsAt,
      endsAt,
      note: input.note ?? null,
      ownerToken: `local-owner-${newId()}`,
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
    const activity = requireReadableActivity(db, activityId)
    // 只有本机创建活动的总负责人可以验收，参与者加入的活动一律不可验收
    if (activity.imported === true || ownerToken === '' || activity.ownerToken !== ownerToken) {
      throw new Error('只有活动总负责人可以验收')
    }
    const task = db.tasks.find((item) => item.id === taskId && item.activityId === activityId)
    if (!task) throw new Error('分工不存在')
    task.status = 'done'
    persist(db)
    return roundTrip(task)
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
    const field = db.fields.find(
      (item) => item.id === input.fieldId && item.taskId === task.id && item.active,
    )
    if (!field) throw new Error('提交项不存在')

    let submission = db.submissions.find(
      (item) => item.taskId === task.id && item.fieldId === field.id,
    )
    if (submission) {
      submission.valueText = input.valueText ?? null
      submission.fileUrl = input.fileUrl ?? null
      submission.status = 'submitted'
      submission.submittedAt = new Date().toISOString()
    } else {
      submission = {
        id: newId(),
        taskId: task.id,
        fieldId: field.id,
        valueText: input.valueText ?? null,
        fileUrl: input.fileUrl ?? null,
        status: 'submitted',
        submittedAt: new Date().toISOString(),
      }
      db.submissions.push(submission)
    }

    if (task.status === 'open') task.status = 'submitted'
    persist(db)
    return roundTrip(submission)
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

  async listMyActivities(): Promise<ActivitySummary[]> {
    const db = readDb()
    return db.activities
      .slice()
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
      .map((activity) => ({
        id: activity.id,
        title: activity.title,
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
