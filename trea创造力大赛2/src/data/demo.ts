export type ActivityKind = 'gala' | 'contest' | 'recruit' | 'lecture' | 'practice'
export type DemoTaskStatus = 'done' | 'open'
export type FieldType = 'text' | 'longtext' | 'file' | 'link'

export interface DemoActivity {
  id: string
  title: string
  kind: ActivityKind
  startsAt: string
  endsAt: string
  status: 'active' | 'archived'
  archivedAt: string | null
}

export interface DemoDepartment {
  id: string
  activityId: string
  name: string
  sort: number
}

export interface DemoField {
  id: string
  label: string
  type: FieldType
  required: boolean
}

export interface DemoTask {
  id: string
  activityId: string
  departmentId: string
  seq: number
  title: string
  assigneeName: string | null
  dueAt: string
  status: DemoTaskStatus
  fields: DemoField[]
  submittedAt?: string
  taskToken: string
}

export interface SubmissionRecord {
  fieldId: string
  value: string
  submittedAt: string
}

export type SubmissionMap = Record<string, SubmissionRecord[]>

export interface ActivityStats {
  total: number
  done: number
  unassigned: number
  late: number
}

export interface NudgeEntry {
  assigneeName: string
  titles: string[]
  links: string[]
}

export interface AiDraft {
  id: string
  department: string
  title: string
  assigneeRole: string
  dueOffsetDays: number
  field: {
    label: string
    type: FieldType
    required: boolean
  }
}

const ACTIVITIES: DemoActivity[] = [
  {
    id: 'a1',
    title: '文学院2026迎新晚会',
    kind: 'gala',
    startsAt: '2026-12-20T19:00+08:00',
    endsAt: '2026-12-20T22:00+08:00',
    status: 'active',
    archivedAt: null,
  },
  {
    id: 'a2',
    title: '文学院2025毕业晚会',
    kind: 'gala',
    startsAt: '2025-06-18T19:00+08:00',
    endsAt: '2025-06-18T22:00+08:00',
    status: 'archived',
    archivedAt: '2025-06-19T00:00:00+08:00',
  },
]

const DEPARTMENTS: DemoDepartment[] = [
  { id: 'd1', activityId: 'a1', name: '策划组', sort: 1 },
  { id: 'd2', activityId: 'a1', name: '宣传组', sort: 2 },
  { id: 'd3', activityId: 'a1', name: '外联组', sort: 3 },
  { id: 'd4', activityId: 'a1', name: '后勤组', sort: 4 },
  { id: 'd5', activityId: 'a1', name: '节目组', sort: 5 },
  { id: 'd6', activityId: 'a2', name: '策划组', sort: 1 },
  { id: 'd7', activityId: 'a2', name: '宣传组', sort: 2 },
  { id: 'd8', activityId: 'a2', name: '后勤组', sort: 3 },
]

const TASKS: DemoTask[] = [
  {
    id: 't1',
    activityId: 'a1',
    departmentId: 'd1',
    seq: 1,
    title: '确定活动流程与时长',
    assigneeName: '张三',
    dueAt: '2026-12-10T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f1', label: '流程表', type: 'file', required: true }],
    submittedAt: '2026-12-09T20:10:00+08:00',
    taskToken: 'demo-token-01',
  },
  {
    id: 't2',
    activityId: 'a1',
    departmentId: 'd1',
    seq: 2,
    title: '撰写主持词',
    assigneeName: '李四',
    dueAt: '2026-12-12T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f2', label: '主持词终稿', type: 'file', required: true }],
    submittedAt: '2026-12-11T21:02:00+08:00',
    taskToken: 'demo-token-02',
  },
  {
    id: 't3',
    activityId: 'a1',
    departmentId: 'd1',
    seq: 3,
    title: '场地申请',
    assigneeName: '王五',
    dueAt: '2026-12-10T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f3', label: '场地申请回执', type: 'file', required: true }],
    submittedAt: '2026-12-08T15:30:00+08:00',
    taskToken: 'demo-token-03',
  },
  {
    id: 't4',
    activityId: 'a1',
    departmentId: 'd2',
    seq: 4,
    title: '设计主视觉海报',
    assigneeName: '赵六',
    dueAt: '2026-12-14T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f4', label: '海报成品', type: 'file', required: true }],
    submittedAt: '2026-12-13T21:40:00+08:00',
    taskToken: 'demo-token-04',
  },
  {
    id: 't5',
    activityId: 'a1',
    departmentId: 'd2',
    seq: 5,
    title: '推文第一稿',
    assigneeName: '孙七',
    dueAt: '2026-12-15T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f5', label: '推文链接', type: 'link', required: true }],
    submittedAt: '2026-12-14T10:12:00+08:00',
    taskToken: 'demo-token-05',
  },
  {
    id: 't6',
    activityId: 'a1',
    departmentId: 'd3',
    seq: 6,
    title: '联系赞助并确认金额',
    assigneeName: '周八',
    dueAt: '2026-12-16T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f6', label: '赞助名单', type: 'file', required: true }],
    submittedAt: '2026-12-15T19:05:00+08:00',
    taskToken: 'demo-token-06',
  },
  {
    id: 't7',
    activityId: 'a1',
    departmentId: 'd3',
    seq: 7,
    title: '签订赞助协议',
    assigneeName: '吴九',
    dueAt: '2026-11-30T18:00:00+08:00',
    status: 'open',
    fields: [{ id: 'f7', label: '协议扫描件', type: 'file', required: true }],
    taskToken: 'demo-token-07',
  },
  {
    id: 't8',
    activityId: 'a1',
    departmentId: 'd4',
    seq: 8,
    title: '采购舞台耗材',
    assigneeName: '郑十',
    dueAt: '2026-12-01T18:00:00+08:00',
    status: 'open',
    fields: [{ id: 'f8', label: '采购清单', type: 'file', required: true }],
    taskToken: 'demo-token-08',
  },
  {
    id: 't9',
    activityId: 'a1',
    departmentId: 'd4',
    seq: 9,
    title: '布置场地',
    assigneeName: '钱一',
    dueAt: '2026-12-20T12:00:00+08:00',
    status: 'open',
    fields: [{ id: 'f9', label: '场地布置照片', type: 'file', required: true }],
    taskToken: 'demo-token-09',
  },
  {
    id: 't10',
    activityId: 'a1',
    departmentId: 'd5',
    seq: 10,
    title: '节目单终稿',
    assigneeName: null,
    dueAt: '2026-12-15T18:00:00+08:00',
    status: 'open',
    fields: [{ id: 'f10', label: '节目单终稿', type: 'file', required: true }],
    taskToken: 'demo-token-10',
  },
  {
    id: 't11',
    activityId: 'a1',
    departmentId: 'd5',
    seq: 11,
    title: '彩排排期',
    assigneeName: null,
    dueAt: '2026-12-18T18:00:00+08:00',
    status: 'open',
    fields: [{ id: 'f11', label: '彩排时间表', type: 'file', required: true }],
    taskToken: 'demo-token-11',
  },
  {
    id: 't12',
    activityId: 'a1',
    departmentId: 'd2',
    seq: 12,
    title: '现场摄影安排',
    assigneeName: null,
    dueAt: '2026-12-19T18:00:00+08:00',
    status: 'open',
    fields: [{ id: 'f12', label: '摄影分工表', type: 'file', required: true }],
    taskToken: 'demo-token-12',
  },
  {
    id: 't21',
    activityId: 'a2',
    departmentId: 'd6',
    seq: 1,
    title: '场地申请',
    assigneeName: '张三',
    dueAt: '2025-06-10T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f21', label: '场地申请回执', type: 'file', required: true }],
    taskToken: 'demo-token-21',
  },
  {
    id: 't22',
    activityId: 'a2',
    departmentId: 'd6',
    seq: 2,
    title: '节目单终稿',
    assigneeName: '李四',
    dueAt: '2025-06-12T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f22', label: '节目单终稿', type: 'file', required: true }],
    taskToken: 'demo-token-22',
  },
  {
    id: 't23',
    activityId: 'a2',
    departmentId: 'd6',
    seq: 3,
    title: '主持人串词',
    assigneeName: '王五',
    dueAt: '2025-06-14T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f23', label: '主持词终稿', type: 'file', required: true }],
    taskToken: 'demo-token-23',
  },
  {
    id: 't24',
    activityId: 'a2',
    departmentId: 'd6',
    seq: 4,
    title: '嘉宾邀请',
    assigneeName: '林知远',
    dueAt: '2025-06-16T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f24', label: '嘉宾名单', type: 'file', required: true }],
    taskToken: 'demo-token-24',
  },
  {
    id: 't25',
    activityId: 'a2',
    departmentId: 'd7',
    seq: 5,
    title: '主视觉海报',
    assigneeName: '王五',
    dueAt: '2025-06-12T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f25', label: '海报成品', type: 'file', required: true }],
    taskToken: 'demo-token-25',
  },
  {
    id: 't26',
    activityId: 'a2',
    departmentId: 'd7',
    seq: 6,
    title: '推文第一稿',
    assigneeName: '赵六',
    dueAt: '2025-06-13T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f26', label: '推文链接', type: 'link', required: true }],
    taskToken: 'demo-token-26',
  },
  {
    id: 't27',
    activityId: 'a2',
    departmentId: 'd7',
    seq: 7,
    title: '入场视频剪辑',
    assigneeName: '孙七',
    dueAt: '2025-06-15T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f27', label: '视频文件', type: 'file', required: true }],
    taskToken: 'demo-token-27',
  },
  {
    id: 't28',
    activityId: 'a2',
    departmentId: 'd7',
    seq: 8,
    title: '现场摄影',
    assigneeName: '周八',
    dueAt: '2025-06-18T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f28', label: '摄影分工表', type: 'file', required: true }],
    taskToken: 'demo-token-28',
  },
  {
    id: 't29',
    activityId: 'a2',
    departmentId: 'd8',
    seq: 9,
    title: '物资清单',
    assigneeName: '钱七',
    dueAt: '2025-06-11T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f29', label: '物资清单', type: 'file', required: true }],
    taskToken: 'demo-token-29',
  },
  {
    id: 't30',
    activityId: 'a2',
    departmentId: 'd8',
    seq: 10,
    title: '场地布置图',
    assigneeName: '周八',
    dueAt: '2025-06-14T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f30', label: '布置图', type: 'file', required: true }],
    taskToken: 'demo-token-30',
  },
  {
    id: 't31',
    activityId: 'a2',
    departmentId: 'd8',
    seq: 11,
    title: '志愿者排班',
    assigneeName: '吴九',
    dueAt: '2025-06-16T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f31', label: '排班表', type: 'file', required: true }],
    taskToken: 'demo-token-31',
  },
  {
    id: 't32',
    activityId: 'a2',
    departmentId: 'd8',
    seq: 12,
    title: '灯光音响',
    assigneeName: '孙七',
    dueAt: '2025-06-18T18:00:00+08:00',
    status: 'done',
    fields: [{ id: 'f32', label: '设备清单', type: 'file', required: true }],
    taskToken: 'demo-token-32',
  },
]

export const INITIAL_SUBMISSIONS: SubmissionMap = {
  t1: [{ fieldId: 'f1', value: 'seed/flow.pdf', submittedAt: '2026-12-09T20:10:00+08:00' }],
  t2: [
    {
      fieldId: 'f2',
      value: 'seed/host-script.docx',
      submittedAt: '2026-12-11T21:02:00+08:00',
    },
  ],
  t3: [{ fieldId: 'f3', value: 'seed/venue.pdf', submittedAt: '2026-12-08T15:30:00+08:00' }],
  t4: [{ fieldId: 'f4', value: 'seed/poster.png', submittedAt: '2026-12-13T21:40:00+08:00' }],
  t5: [
    {
      fieldId: 'f5',
      value: 'https://example.com/article/1',
      submittedAt: '2026-12-14T10:12:00+08:00',
    },
  ],
  t6: [
    {
      fieldId: 'f6',
      value: 'seed/sponsors.xlsx',
      submittedAt: '2026-12-15T19:05:00+08:00',
    },
  ],
}

export const AI_DRAFTS: AiDraft[] = [
  {
    id: 'draft-1',
    department: '策划组',
    title: '确认毕业晚会流程与时长',
    assigneeRole: '策划负责人',
    dueOffsetDays: 10,
    field: { label: '流程表', type: 'file', required: true },
  },
  {
    id: 'draft-2',
    department: '宣传组',
    title: '出主视觉海报与预热推文',
    assigneeRole: '宣传负责人',
    dueOffsetDays: 14,
    field: { label: '主视觉成品', type: 'file', required: true },
  },
  {
    id: 'draft-3',
    department: '外联组',
    title: '联系赞助并确认金额',
    assigneeRole: '外联负责人',
    dueOffsetDays: 7,
    field: { label: '赞助名单', type: 'file', required: true },
  },
]

function taskDone(task: DemoTask, submissions: SubmissionMap): boolean {
  if (task.status === 'done') return true
  const required = task.fields.filter((field) => field.required)
  if (required.length === 0) return false
  const records = submissions[task.id] ?? []
  return required.every((field) => records.some((record) => record.fieldId === field.id))
}

export function findActivity(id: string): DemoActivity | undefined {
  return ACTIVITIES.find((activity) => activity.id === id)
}

export function listDepartments(activityId: string): DemoDepartment[] {
  return DEPARTMENTS.filter((department) => department.activityId === activityId).sort(
    (a, b) => a.sort - b.sort,
  )
}

export function listTasks(activityId: string): DemoTask[] {
  return TASKS.filter((task) => task.activityId === activityId).sort((a, b) => a.seq - b.seq)
}

export function findTask(taskId: string): DemoTask | undefined {
  return TASKS.find((task) => task.id === taskId)
}

export function findTaskByToken(token: string): DemoTask | undefined {
  return TASKS.find((task) => task.taskToken === token)
}

export function activityStats(
  activityId: string,
  submissions: SubmissionMap = INITIAL_SUBMISSIONS,
): ActivityStats {
  const tasks = listTasks(activityId)
  const now = Date.now()
  return tasks.reduce<ActivityStats>(
    (stats, task) => {
      const done = taskDone(task, submissions)
      const late = !done && new Date(task.dueAt).getTime() < now
      return {
        total: stats.total + 1,
        done: stats.done + (done ? 1 : 0),
        unassigned: stats.unassigned + (task.assigneeName === null ? 1 : 0),
        late: stats.late + (late ? 1 : 0),
      }
    },
    { total: 0, done: 0, unassigned: 0, late: 0 },
  )
}

export function nudgeEntries(
  activityId: string,
  submissions: SubmissionMap = INITIAL_SUBMISSIONS,
): NudgeEntry[] {
  const grouped = new Map<string, NudgeEntry>()
  listTasks(activityId).forEach((task) => {
    if (task.assigneeName === null || taskDone(task, submissions)) return
    const existing = grouped.get(task.assigneeName)
    const link = `/t/${task.taskToken}`
    if (existing) {
      existing.titles.push(task.title)
      existing.links.push(link)
      return
    }
    grouped.set(task.assigneeName, {
      assigneeName: task.assigneeName,
      titles: [task.title],
      links: [link],
    })
  })
  return Array.from(grouped.values())
}

export function formatMonthDay(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '——'
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${month}-${day}`
}

export function formatMonthDayTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '——'
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${month}-${day} ${hour}:${minute}`
}
