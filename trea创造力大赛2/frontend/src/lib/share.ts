import type { ActivityBundle, ActivityKind } from './dataTypes'

/** 活动链接里携带的只读快照：参与者无需本机数据即可查看 */
export interface SharedActivity {
  activityId?: string
  title: string
  kind: ActivityKind
  startsAt: string | null
  endsAt: string | null
  note: string | null
  departments: { name: string; headcount: number | null }[]
  tasks: { title: string; departmentIndex: number | null; assigneeNames: string[] }[]
}

const KINDS: ActivityKind[] = ['gala', 'contest', 'lecture', 'recruit', 'practice']

function encodeBase64(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary)
}

function decodeBase64(value: string): string {
  const binary = atob(value)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function encodeActivityShare(bundle: ActivityBundle): string {
  const data: SharedActivity = {
    activityId: bundle.activity.id,
    title: bundle.activity.title,
    kind: bundle.activity.kind,
    startsAt: bundle.activity.startsAt,
    endsAt: bundle.activity.endsAt,
    note: bundle.activity.note ?? null,
    departments: bundle.departments.map((department) => ({
      name: department.name,
      headcount: department.headcount ?? null,
    })),
    tasks: bundle.tasks.map((task) => {
      const index = bundle.departments.findIndex((department) => department.id === task.departmentId)
      const names =
        task.assigneeNames && task.assigneeNames.length > 0
          ? task.assigneeNames
          : task.assigneeName
            ? [task.assigneeName]
            : []
      return {
        title: task.title,
        departmentIndex: index >= 0 ? index : null,
        assigneeNames: [...names],
      }
    }),
  }
  return encodeBase64(JSON.stringify(data))
}

export function decodeActivityShare(payload: string): SharedActivity | null {
  if (payload === '') return null
  try {
    const parsed: unknown = JSON.parse(decodeBase64(payload))
    if (typeof parsed !== 'object' || parsed === null) return null
    const value = parsed as Record<string, unknown>
    if (typeof value.title !== 'string' || !KINDS.includes(value.kind as ActivityKind)) return null
    if (!Array.isArray(value.departments)) return null
    return {
      activityId: typeof value.activityId === 'string' ? value.activityId : undefined,
      title: value.title,
      kind: value.kind as ActivityKind,
      startsAt: typeof value.startsAt === 'string' ? value.startsAt : null,
      endsAt: typeof value.endsAt === 'string' ? value.endsAt : null,
      note: typeof value.note === 'string' ? value.note : null,
      departments: value.departments
        .filter(
          (item): item is { name: string; headcount: number | null } =>
            typeof item === 'object' &&
            item !== null &&
            typeof (item as Record<string, unknown>).name === 'string',
        )
        .map((item) => ({
          name: item.name,
          headcount: typeof item.headcount === 'number' ? item.headcount : null,
        })),
      tasks: (Array.isArray(value.tasks) ? value.tasks : [])
        .filter(
          (item): item is { title: string; departmentIndex: number | null; assigneeNames: string[] } =>
            typeof item === 'object' && item !== null && typeof (item as Record<string, unknown>).title === 'string',
        )
        .map((item) => ({
          title: item.title,
          departmentIndex: typeof item.departmentIndex === 'number' ? item.departmentIndex : null,
          assigneeNames: Array.isArray(item.assigneeNames)
            ? item.assigneeNames.filter((name): name is string => typeof name === 'string')
            : [],
        })),
    }
  } catch {
    return null
  }
}
