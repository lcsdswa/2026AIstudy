import type { ActivityKind } from './dataTypes'

/** 新建活动的表单草稿：从「确认任务拆分」返回时用来还原已填内容 */
export interface NewActivityDraft {
  name: string
  kind: ActivityKind
  startDate: string
  startHour: string
  startMinute: string
  endDate: string
  endHour: string
  endMinute: string
  deptCount: string
  deptRows: { name: string; headcount: string }[]
  extra: string
}

const DRAFT_KEY = 'paihuo:new-draft:v1'

export function saveNewDraft(draft: NewActivityDraft): void {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // 存储不可用时放弃还原，主流程不中断
  }
}

export function readNewDraft(): NewActivityDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY)
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null

    const candidate = parsed as Record<string, unknown>
    if (typeof candidate.name !== 'string' || typeof candidate.kind !== 'string') return null
    if (typeof candidate.startDate !== 'string' || typeof candidate.startHour !== 'string') return null
    if (typeof candidate.startMinute !== 'string') return null
    if (typeof candidate.endDate !== 'string' || typeof candidate.endHour !== 'string') return null
    if (typeof candidate.endMinute !== 'string') return null
    if (typeof candidate.deptCount !== 'string') return null
    if (typeof candidate.extra !== 'string' || !Array.isArray(candidate.deptRows)) return null

    const deptRows = candidate.deptRows.flatMap((row: unknown) => {
      if (typeof row !== 'object' || row === null) return []
      const item = row as Record<string, unknown>
      if (typeof item.name !== 'string' || typeof item.headcount !== 'string') return []
      return [{ name: item.name, headcount: item.headcount }]
    })

    return {
      name: candidate.name,
      kind: candidate.kind as ActivityKind,
      startDate: candidate.startDate,
      startHour: candidate.startHour,
      startMinute: candidate.startMinute,
      endDate: candidate.endDate,
      endHour: candidate.endHour,
      endMinute: candidate.endMinute,
      deptCount: candidate.deptCount,
      deptRows,
      extra: candidate.extra,
    }
  } catch {
    return null
  }
}

export function clearNewDraft(): void {
  try {
    window.localStorage.removeItem(DRAFT_KEY)
  } catch {
    // 忽略存储异常
  }
}
