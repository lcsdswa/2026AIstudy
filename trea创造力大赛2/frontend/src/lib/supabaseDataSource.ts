import type { DataSource } from './dataSource'
import { readSessionToken } from './session'
import {
  summarizeTasks,
  type Activity,
  type ActivityBundle,
  type ActivitySummary,
  type AddTaskAttachmentInput,
  type AiChatMessage,
  type AiChatReply,
  type AppMessage,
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
  type TaskWithProgress,
  type UpdateActivityInput,
} from './dataTypes'

const RAW_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const RAW_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()
/** Vite 开发/预览端口仍是本地演示；其余 http(s) 页面默认走同源后端（含内网 IP、公网隧道） */
const isLocalDev = window.location.port === '5173' || window.location.port === '4173'
const servedByBackend = window.location.protocol !== 'file:' && !isLocalDev
const SUPABASE_URL = (RAW_URL !== '' ? RAW_URL : servedByBackend ? window.location.origin : '').replace(/\/+$/, '')
const SUPABASE_ANON_KEY = RAW_KEY !== '' ? RAW_KEY : servedByBackend ? 'local' : ''

/** 配好 Supabase 或由本地后端托管时自动切换；否则仍走本地演示版 */
export const isSupabaseEnabled = SUPABASE_URL !== '' && SUPABASE_ANON_KEY !== ''

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!isSupabaseEnabled) throw new Error('后端未配置')
  let response: Response
  try {
    response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    })
  } catch {
    throw new Error('连不上后端服务，请确认后端已启动')
  }

  let body: { message?: string } | null = null
  try {
    body = (await response.json()) as { message?: string }
  } catch {
    body = null
  }

  if (!response.ok) {
    const message = String(body?.message ?? '')
    if (message === 'not_allowed') throw new Error('名单中没有这个人，请联系活动负责人')
    if (message === 'student_id_not_found') {
      throw new Error('学号不在可使用名单中，请联系活动负责人')
    }
    if (message === 'name_mismatch') {
      throw new Error('姓名与学号不匹配，请检查是否填反或输错')
    }
    if (message === 'unauthorized') {
      // 账号被移出名单或会话过期：通知全局守卫回到登录页
      window.dispatchEvent(new Event('paihuo:unauthorized'))
      throw new Error('登录已失效，请重新登录')
    }
    if (message === 'credentials_required') throw new Error('请填写姓名和学号')
    if (message === 'student_id_exists') throw new Error('这个学号已经注册过，请直接登录')
    if (message === 'invalid_student_id') {
      throw new Error('学号需为 4-20 位字母、数字、下划线或短横线')
    }
    if (message === 'invalid_name') throw new Error('姓名需为 1-20 个字，且不能包含空格或标点')
    if (body === null) {
      throw new Error(
        `当前页面不是从后端服务打开的（${window.location.origin}），请改用 http://localhost:8787`,
      )
    }
    throw new Error(message !== '' && !message.startsWith('PGRST') ? message : '数据异常，请稍后重试')
  }

  if (body === null) {
    throw new Error(
      `后端返回内容无法识别（${window.location.origin}），请确认页面是从 http://localhost:8787 打开的`,
    )
  }
  return body as unknown as T
}

function sessionArgs(): Record<string, unknown> {
  const token = readSessionToken()
  return token === '' ? {} : { p_session: token }
}

function newId(): string {
  // 手机通过 http://局域网IP 访问时不是安全上下文，randomUUID 可能不可用
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/** 本机保存的所有 owner token，用于从后端取回自己创建的活动 */
function readOwnerTokens(): string[] {
  const tokens: string[] = []
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index)
      if (key === null || !key.startsWith('paihuo:owner:')) continue
      const token = window.localStorage.getItem(key)
      if (token !== null && token !== '') tokens.push(token)
    }
  } catch {
    return []
  }
  return Array.from(new Set(tokens))
}

function hasOwnerToken(activityId: string): boolean {
  try {
    const token = window.localStorage.getItem(`paihuo:owner:${activityId}`)
    return token !== null && token !== ''
  } catch {
    return false
  }
}

/* ---------------------------------------------------------------- 参与者加入的活动 */

// 参与者加入的活动只在本机保存一份快照，不写入后端
const IMPORT_KEY = 'paihuo:imported:v2'

function readImported(): ActivityBundle[] {
  try {
    const raw = window.localStorage.getItem(IMPORT_KEY)
    if (raw === null) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as ActivityBundle[]) : []
  } catch {
    return []
  }
}

function writeImported(bundles: ActivityBundle[]): void {
  try {
    window.localStorage.setItem(IMPORT_KEY, JSON.stringify(bundles))
  } catch {
    // 本地快照写入失败时忽略
  }
}

function importedSummary(bundle: ActivityBundle): ActivitySummary {
  return {
    id: bundle.activity.id,
    title: bundle.activity.title,
    status: bundle.activity.status,
    startsAt: bundle.activity.startsAt,
    endsAt: bundle.activity.endsAt,
    archivedAt: bundle.activity.archivedAt,
    stats: summarizeTasks(bundle.tasks),
  }
}

function summarizeImported(input: ImportActivityInput): ActivityBundle {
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

  const departments: Department[] = input.departments.map((item, index) => ({
    id: newId(),
    activityId: activity.id,
    name: item.name,
    sort: index + 1,
    headcount: item.headcount,
  }))

  const tasks: TaskWithProgress[] = (input.tasks ?? []).map((item, index) => {
    const department =
      item.departmentIndex !== null &&
      item.departmentIndex >= 0 &&
      item.departmentIndex < departments.length
        ? departments[item.departmentIndex]
        : null
    return {
      id: newId(),
      activityId: activity.id,
      departmentId: department?.id ?? null,
      seq: index + 1,
      title: item.title,
      assigneeName: item.assigneeNames.length > 0 ? item.assigneeNames.join('、') : null,
      assigneeNames: item.assigneeNames.length > 0 ? [...item.assigneeNames] : undefined,
      assigneeContact: null,
      dueAt: null,
      status: 'open',
      taskToken: null,
      nudgeCount: 0,
      reviewNote: null,
      reviewedAt: null,
      attachments: [],
      done: 0,
      total: 0,
    }
  })

  return { activity, departments, tasks }
}

/* ---------------------------------------------------------------- 数据源 */

export const supabaseDataSource: DataSource = {
  async login(name: string, studentId: string): Promise<{ token: string; user: AppUser }> {
    return rpc<{ token: string; user: AppUser }>('login', {
      p_name: name,
      p_student_id: studentId,
    })
  },

  async register(name: string, studentId: string): Promise<{ token: string; user: AppUser }> {
    return rpc<{ token: string; user: AppUser }>('register', {
      p_name: name,
      p_student_id: studentId,
    })
  },

  async me(token: string): Promise<AppUser> {
    return rpc<AppUser>('me', { p_session: token })
  },

  async logout(token: string): Promise<{ ok: boolean }> {
    return rpc<{ ok: boolean }>('logout', { p_session: token })
  },

  async listMessages(): Promise<AppMessage[]> {
    return rpc<AppMessage[]>('list_messages', sessionArgs())
  },

  async markMessagesRead(messageIds?: string[]): Promise<{ ok: boolean }> {
    return rpc<{ ok: boolean }>('mark_messages_read', {
      ...sessionArgs(),
      ...(messageIds !== undefined ? { p_ids: messageIds } : {}),
    })
  },

  async aiChat(message: string, history: AiChatMessage[]): Promise<AiChatReply> {
    return rpc<AiChatReply>('ai_chat', {
      ...sessionArgs(),
      p_message: message,
      p_history: history,
    })
  },

  async listMyTasks(): Promise<MyTask[]> {
    return rpc<MyTask[]>('list_my_tasks', sessionArgs())
  },

  async getMyTask(taskId: string): Promise<TaskDetail> {
    return rpc<TaskDetail>('get_my_task', { ...sessionArgs(), p_task: taskId })
  },

  async submitMyField(
    taskId: string,
    fieldId: string,
    valueText: string | null,
    fileUrl: string | null,
  ): Promise<Submission> {
    return rpc<Submission>('submit_my_field', {
      ...sessionArgs(),
      p_task: taskId,
      p_field: fieldId,
      p_value_text: valueText,
      p_file_url: fileUrl,
    })
  },

  async addMyTaskAttachment(
    taskId: string,
    input: { name: string; mime: string; size: number; dataUrl: string },
  ): Promise<TaskAttachment> {
    return rpc<TaskAttachment>('add_my_attachment', {
      ...sessionArgs(),
      p_task: taskId,
      p_name: input.name,
      p_mime: input.mime,
      p_size: input.size,
      p_data_url: input.dataUrl,
    })
  },

  async removeMyTaskAttachment(taskId: string, attachmentId: string): Promise<{ ok: boolean }> {
    return rpc<{ ok: boolean }>('remove_my_attachment', {
      ...sessionArgs(),
      p_task: taskId,
      p_attachment: attachmentId,
    })
  },

  async updateMyTaskNote(taskId: string, note: string): Promise<{ submitNote: string | null }> {
    return rpc<{ submitNote: string | null }>('update_my_task_note', {
      ...sessionArgs(),
      p_task: taskId,
      p_note: note,
    })
  },

  async createActivity(input: CreateActivityInput): Promise<{ activity: Activity; ownerToken: string }> {
    return rpc<{ activity: Activity; ownerToken: string }>('create_activity_as_user', {
      ...sessionArgs(),
      p_title: input.title,
      p_kind: input.kind,
      p_starts_at: input.startsAt ?? null,
      p_ends_at: input.endsAt ?? null,
      p_note: input.note ?? null,
      p_departments: input.departments ?? [],
    })
  },

  async updateActivity(input: UpdateActivityInput, _ownerToken: string): Promise<Activity> {
    const patch: Record<string, unknown> = {}
    if (input.title !== undefined) patch.title = input.title
    if (input.kind !== undefined) patch.kind = input.kind
    if (input.startsAt !== undefined) patch.startsAt = input.startsAt
    if (input.endsAt !== undefined) patch.endsAt = input.endsAt
    if (input.note !== undefined) patch.note = input.note
    if (input.departments !== undefined) {
      patch.departments = input.departments.map((item) => ({
        id: item.id ?? null,
        name: item.name,
        headcount: item.headcount,
      }))
    }
    return rpc<Activity>('update_activity_as_user', {
      ...sessionArgs(),
      p_activity: input.activityId,
      p_patch: patch,
    })
  },

  async deleteActivity(activityId: string, _ownerToken: string): Promise<{ ok: boolean }> {
    return rpc<{ ok: boolean }>('delete_activity_as_user', {
      ...sessionArgs(),
      p_activity: activityId,
    })
  },

  async acceptTask(taskId: string, activityId: string, _ownerToken: string): Promise<Task> {
    void activityId
    return rpc<Task>('accept_task_as_user', { ...sessionArgs(), p_task: taskId })
  },

  async rejectTask(taskId: string, activityId: string, _ownerToken: string, note: string): Promise<Task> {
    void activityId
    return rpc<Task>('reject_task_as_user', {
      ...sessionArgs(),
      p_task: taskId,
      p_note: note,
    })
  },

  async issueTaskToken(taskId: string, activityId: string, _ownerToken: string): Promise<{ taskToken: string }> {
    void activityId
    return rpc<{ taskToken: string }>('issue_task_token_as_user', {
      ...sessionArgs(),
      p_task: taskId,
    })
  },

  async getActivity(activityId: string, _ownerToken: string): Promise<ActivityBundle> {
    const imported = readImported().find((bundle) => bundle.activity.id === activityId)
    if (imported) return clone(imported)
    return rpc<ActivityBundle>('get_activity_as_user', {
      ...sessionArgs(),
      p_id: activityId,
    })
  },

  async upsertTask(input: TaskDraftInput, _ownerToken: string): Promise<Task> {
    const payload: Record<string, unknown> = {
      activityId: input.activityId,
      departmentId: input.departmentId ?? null,
      title: input.title,
      assigneeNames: input.assigneeNames ?? (input.assigneeName ? [input.assigneeName] : []),
      assigneeContact: input.assigneeContact ?? null,
      dueAt: input.dueAt ?? null,
    }
    if (input.id !== undefined) payload.id = input.id
    if (input.fields !== undefined) payload.fields = input.fields
    return rpc<Task>('upsert_task_as_user', { ...sessionArgs(), p_task: payload })
  },

  async deleteTask(taskId: string, _ownerToken: string): Promise<{ ok: boolean }> {
    return rpc<{ ok: boolean }>('delete_task_as_user', { ...sessionArgs(), p_task: taskId })
  },

  async getTaskByToken(taskToken: string): Promise<TaskDetail> {
    return rpc<TaskDetail>('get_task_by_token', { p_token: taskToken })
  },

  async submitField(input: SubmitFieldInput): Promise<Submission> {
    return rpc<Submission>('submit_field', {
      task_token: input.taskToken,
      field_id: input.fieldId,
      value_text: input.valueText ?? null,
      file_url: input.fileUrl ?? null,
    })
  },

  async addTaskAttachment(input: AddTaskAttachmentInput): Promise<TaskAttachment> {
    return rpc<TaskAttachment>('add_task_attachment', {
      p_token: input.taskToken,
      p_name: input.name,
      p_mime: input.mime,
      p_size: input.size,
      p_data_url: input.dataUrl,
    })
  },

  async removeTaskAttachment(taskToken: string, attachmentId: string): Promise<{ ok: boolean }> {
    return rpc<{ ok: boolean }>('remove_task_attachment', {
      p_token: taskToken,
      p_attachment: attachmentId,
    })
  },

  async importActivity(input: ImportActivityInput): Promise<{ activityId: string }> {
    if (input.sourceActivityId !== undefined && hasOwnerToken(input.sourceActivityId)) {
      throw new Error('这是你自己创建的活动，无需加入')
    }

    const current = readImported()
    const existing = current.find(
      (bundle) =>
        bundle.activity.title === input.title &&
        bundle.activity.startsAt === input.startsAt &&
        bundle.activity.endsAt === input.endsAt,
    )
    if (existing) return { activityId: existing.activity.id }

    const bundle = summarizeImported(input)
    writeImported([...current, bundle])
    return { activityId: bundle.activity.id }
  },

  async listMyActivities(): Promise<ActivitySummary[]> {
    const imported = readImported().map(importedSummary)
    const token = readSessionToken()
    const remote =
      token !== ''
        ? await rpc<ActivitySummary[]>('list_my_activities', { p_session: token })
        : []

    return [...remote, ...imported].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1
      const aTime = a.startsAt !== null ? new Date(a.startsAt).getTime() : 0
      const bTime = b.startsAt !== null ? new Date(b.startsAt).getTime() : 0
      return bTime - aTime
    })
  },

  async listOwnerMessages(): Promise<OwnerMessage[]> {
    const tokens = readOwnerTokens()
    if (tokens.length === 0) return []
    return rpc<OwnerMessage[]>('list_owner_messages', { p_tokens: tokens })
  },
}
