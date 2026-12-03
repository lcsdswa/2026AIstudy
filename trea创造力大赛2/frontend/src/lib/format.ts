const DATE_FMT = new Intl.DateTimeFormat('zh-CN', {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function formatDue(iso: string | null): string {
  if (!iso) return '未设截止'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '未设截止'
  return DATE_FMT.format(date)
}

export function remainingDays(iso: string | null): number | null {
  if (!iso) return null
  const diff = new Date(iso).getTime() - Date.now()
  if (Number.isNaN(diff)) return null
  return Math.ceil(diff / 86_400_000)
}

export interface DateTimeParts {
  date: string
  hour: string
  minute: string
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function todayInput(): string {
  const now = new Date()
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
}

/** 把「年月日 + 时 + 分」拼成 ISO，缺项或越界返回 null */
export function composeDateTime(date: string, hourText: string, minuteText: string): string | null {
  if (date.trim() === '' || hourText.trim() === '' || minuteText.trim() === '') return null
  const hour = Number.parseInt(hourText, 10)
  const minute = Number.parseInt(minuteText, 10)
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  const local = `${date}T${pad2(hour)}:${pad2(minute)}:00`
  const parsed = new Date(local)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

/** 把 ISO 拆回本地「年月日 + 时 + 分」，用于编辑表单回填 */
export function splitDateTime(iso: string | null): DateTimeParts {
  if (!iso) return { date: '', hour: '', minute: '' }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return { date: '', hour: '', minute: '' }
  return {
    date: `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`,
    hour: pad2(date.getHours()),
    minute: pad2(date.getMinutes()),
  }
}
