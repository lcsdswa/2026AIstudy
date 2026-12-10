import { useSyncExternalStore } from 'react'
import {
  INITIAL_SUBMISSIONS,
  findTask,
  type SubmissionMap,
  type SubmissionRecord,
} from '@/data/demo'

const STORAGE_KEY = 'paihuo:demo:submissions:v1'

export interface TaskState {
  done: boolean
  records: SubmissionRecord[]
  doneRequired: number
  totalRequired: number
}

const listeners = new Set<() => void>()

function isSubmissionRecord(value: unknown): value is SubmissionRecord {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (
    typeof record.fieldId === 'string' &&
    typeof record.value === 'string' &&
    typeof record.submittedAt === 'string'
  )
}

function isSubmissionMap(value: unknown): value is SubmissionMap {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.values(value as Record<string, unknown>).every(
    (records) => Array.isArray(records) && records.every(isSubmissionRecord),
  )
}

function read(): SubmissionMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return INITIAL_SUBMISSIONS
    const parsed: unknown = JSON.parse(raw)
    if (isSubmissionMap(parsed)) return { ...INITIAL_SUBMISSIONS, ...parsed }
  } catch {
    // 读写失败时退回初始数据
  }
  return INITIAL_SUBMISSIONS
}

let submissions: SubmissionMap = read()

function emit(): void {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): SubmissionMap {
  return submissions
}

export function useDemoStore(): {
  submissions: SubmissionMap
  submit: (taskId: string, fieldId: string, value: string) => void
  getTaskState: (taskId: string) => TaskState
} {
  const current = useSyncExternalStore(subscribe, getSnapshot)

  function submit(taskId: string, fieldId: string, value: string): void {
    const record: SubmissionRecord = {
      fieldId,
      value,
      submittedAt: new Date().toISOString(),
    }
    const existing = submissions[taskId] ?? []
    const next: SubmissionMap = {
      ...submissions,
      [taskId]: [...existing.filter((item) => item.fieldId !== fieldId), record],
    }
    submissions = next
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // 存储不可用时只保留内存状态
    }
    emit()
  }

  function getTaskState(taskId: string): TaskState {
    const task = findTask(taskId)
    const records = current[taskId] ?? []
    const required = task ? task.fields.filter((field) => field.required) : []
    const doneRequired = required.filter((field) =>
      records.some((record) => record.fieldId === field.id),
    ).length
    return {
      done: required.length > 0 && doneRequired === required.length,
      records,
      doneRequired,
      totalRequired: required.length,
    }
  }

  return { submissions: current, submit, getTaskState }
}
