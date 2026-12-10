import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ProgressRing from '@/components/ProgressRing'
import { useActivityBundle, useNudgeList } from '@/hooks/useDataSource'
import { buildLocalNudge } from '@/lib/ai'
import {
  isTaskComplete,
  isTaskUnassigned,
  summarizeTasks,
  type ActivityBundle,
  type NudgeEntry,
  type TaskWithProgress,
} from '@/lib/dataTypes'
import { remainingDays } from '@/lib/format'

type RowTone = 'late' | 'soon' | 'done' | 'neutral'

function BackIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

function formatDay(iso: string | null): string {
  if (!iso) return '——'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '——'
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function taskNumber(seq: number): string {
  return `#A-${String(seq).padStart(2, '0')}`
}

function rowTone(task: TaskWithProgress): RowTone {
  if (isTaskComplete(task)) return 'done'
  if (task.status === 'cancelled') return 'neutral'
  const days = remainingDays(task.dueAt)
  if (days !== null && days < 0) return 'late'
  if (days !== null && days <= 3) return 'soon'
  return 'neutral'
}

function BoardTaskRow({ task }: { task: TaskWithProgress }) {
  const tone = rowTone(task)
  const unassigned = isTaskUnassigned(task)

  return (
    <li className="task-row" data-status={tone}>
      <span className="num">{taskNumber(task.seq)}</span>
      <div className="task-main">
        <span className="task-title">{task.title}</span>
        {tone === 'late' ? <span className="flag flag-late">逾期</span> : null}
        {tone === 'soon' ? <span className="flag flag-soon">临期</span> : null}
      </div>
      <span className={`assignee${unassigned ? ' is-empty' : ''}`}>{unassigned ? '——' : task.assigneeName}</span>
      <span className="due tabular">{formatDay(task.dueAt)}</span>
    </li>
  )
}

interface TaskGroup {
  key: string
  name: string
  tasks: TaskWithProgress[]
}

export function TaskGroups({ bundle }: { bundle: ActivityBundle }) {
  const groups: TaskGroup[] = bundle.departments.map((department) => ({
    key: department.id,
    name: department.name,
    tasks: bundle.tasks.filter((task) => task.departmentId === department.id),
  }))

  const knownDepartmentIds = new Set(bundle.departments.map((department) => department.id))
  const ungrouped = bundle.tasks.filter(
    (task) => task.departmentId === null || !knownDepartmentIds.has(task.departmentId),
  )
  if (ungrouped.length > 0) {
    groups.push({ key: 'ungrouped', name: '未分组', tasks: ungrouped })
  }

  return (
    <div className="groups">
      {groups.map((group) => {
        const stats = summarizeTasks(group.tasks)
        return (
          <section className="group" key={group.key}>
            <div className="group-head">
              <h2 className="h3">{group.name}</h2>
              <span className="group-count tabular">
                {stats.done}/{stats.total}
              </span>
            </div>
            <ul className="task-list">
              {group.tasks.length === 0 ? <li className="group-empty">暂无任务</li> : null}
              {group.tasks.map((task) => (
                <BoardTaskRow key={task.id} task={task} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

export function ActivityStatusLine({ bundle }: { bundle: ActivityBundle }) {
  const stats = summarizeTasks(bundle.tasks)
  return (
    <div className="head-sub">
      <span className="status-line tabular">
        {stats.done} 项已完成，{stats.unassigned} 项还没人接
      </span>
      <ProgressRing done={stats.done} total={stats.total} />
    </div>
  )
}

function absoluteLink(path: string): string {
  const base = window.location.href.split('#')[0]
  return `${base}#${path}`
}

function nudgeTextFor(entry: NudgeEntry): string {
  const [text] = buildLocalNudge([
    {
      assignee_name: entry.assigneeName,
      task_titles: entry.taskTitles,
      links: entry.links.map(absoluteLink),
    },
  ])
  return text ? text.text : ''
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function NudgeSlip({ activityId, unassigned }: { activityId: string; unassigned: number }) {
  const nudge = useNudgeList()
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<NudgeEntry[]>([])
  const [copiedName, setCopiedName] = useState<string | null>(null)
  const [nudgeError, setNudgeError] = useState<string | null>(null)

  async function handleNudge(): Promise<void> {
    setNudgeError(null)
    try {
      const result = await nudge.mutateAsync(activityId)
      setEntries(result)
      setCopiedName(null)
      setOpen(true)
    } catch {
      setNudgeError('催办生成失败，稍后重试')
    }
  }

  async function handleCopy(entry: NudgeEntry): Promise<void> {
    const copied = await copyText(nudgeTextFor(entry))
    setCopiedName(copied ? entry.assigneeName : null)
  }

  return (
    <>
      {open ? (
        <div className="layer" role="dialog" aria-modal="true" aria-label="催办文本">
          <button
            type="button"
            className="scrim"
            aria-label="关闭催办"
            onClick={() => setOpen(false)}
          />
          <div className="sheet">
            <h2 className="sheet-h">催办文本</h2>
            {entries.length === 0 ? <p className="nudge-text">没有可催办的任务</p> : null}
            {entries.map((entry) => (
              <div key={entry.assigneeName}>
                <div className="flex items-center justify-between gap-2 px-3 pt-2">
                  <span className="small soft">@{entry.assigneeName}</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-compact"
                    onClick={() => void handleCopy(entry)}
                  >
                    {copiedName === entry.assigneeName ? '已复制' : '复制'}
                  </button>
                </div>
                <p className="nudge-text">{nudgeTextFor(entry)}</p>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-ghost btn-block sheet-close-btn"
              onClick={() => setOpen(false)}
            >
              关闭
            </button>
          </div>
        </div>
      ) : null}

      <footer className="slip">
        <span className="slip-text tabular">
          {nudgeError ?? (unassigned > 0 ? `${unassigned} 项还没人接` : '暂无待催办任务')}
        </span>
        <button
          type="button"
          className="btn btn-primary btn-compact"
          disabled={nudge.isPending}
          onClick={() => void handleNudge()}
        >
          {nudge.isPending ? '生成中…' : '生成催办'}
        </button>
      </footer>
    </>
  )
}

export default function Board() {
  const { id } = useParams<{ id: string }>()
  const bundleQuery = useActivityBundle(id)
  const bundle = bundleQuery.data
  const stats = bundle ? summarizeTasks(bundle.tasks) : null

  return (
    <section className="screen" id="screen-board" aria-label="活动看板">
      <div className="scr-body">
        {bundleQuery.isLoading ? (
          <div className="page-col">
            <div className="empty">
              <p>正在读取看板…</p>
            </div>
          </div>
        ) : null}

        {bundleQuery.isError ? (
          <div className="page-col">
            <div className="empty">
              <p>读不到数据，稍后重试</p>
              <button type="button" className="btn btn-primary" onClick={() => void bundleQuery.refetch()}>
                重试
              </button>
            </div>
          </div>
        ) : null}

        {bundle ? (
          <div className="board-layout">
            <aside className="board-side">
              <header className="scr-head">
                <div className="head-top">
                  <Link to="/" className="icon-btn" aria-label="返回我的活动">
                    <BackIcon />
                  </Link>
                  <span className="crumb">活动看板</span>
                </div>
                <h1 className="display">{bundle.activity.title}</h1>
                <ActivityStatusLine bundle={bundle} />
                <div className="note-row">
                  <Link to={`/a/${bundle.activity.id}/tasks`} className="btn btn-ghost btn-compact">
                    任务列表
                  </Link>
                  <Link to={`/a/${bundle.activity.id}/export`} className="btn btn-ghost btn-compact">
                    汇总导出
                  </Link>
                </div>
              </header>
            </aside>
            <div className="board-main">
              {bundle.tasks.length === 0 ? (
                <div className="empty">
                  <p>还没有任务</p>
                  <Link to={`/a/${bundle.activity.id}/ai`} className="btn btn-primary">
                    AI 拆分工
                  </Link>
                </div>
              ) : (
                <TaskGroups bundle={bundle} />
              )}
            </div>
          </div>
        ) : null}
      </div>

      {bundle && stats ? (
        <NudgeSlip activityId={bundle.activity.id} unassigned={stats.unassigned} />
      ) : null}
    </section>
  )
}
