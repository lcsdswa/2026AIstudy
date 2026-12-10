import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { NudgeSlip } from '@/components/ActivityView'
import { useActivityBundle, useDeleteTask, useIssueToken } from '@/hooks/useDataSource'
import { formatDue, remainingDays } from '@/lib/format'
import { isTaskComplete, isTaskUnassigned, summarizeTasks, type TaskWithProgress } from '@/lib/dataTypes'

function BackIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 7h14M10 7V5h4v2M8 7l1 12h6l1-12" />
    </svg>
  )
}

function toneFor(task: TaskWithProgress): 'late' | 'soon' | 'done' | 'neutral' {
  if (isTaskComplete(task)) return 'done'
  if (task.status === 'cancelled') return 'neutral'
  const days = remainingDays(task.dueAt)
  if (days !== null && days < 0) return 'late'
  if (days !== null && days <= 3) return 'soon'
  return 'neutral'
}

function taskLink(token: string): string {
  const base = window.location.href.split('#')[0]
  return `${base}#/t/${token}`
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export default function TaskList() {
  const { id } = useParams<{ id: string }>()
  const bundleQuery = useActivityBundle(id)
  const deleteTask = useDeleteTask()
  const issueToken = useIssueToken()

  const [copiedTaskId, setCopiedTaskId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  async function handleDelete(task: TaskWithProgress): Promise<void> {
    if (!id) return
    setActionError(null)
    try {
      await deleteTask.mutateAsync({ taskId: task.id, activityId: id })
    } catch (error) {
      setActionError(error instanceof Error ? error.message : '删除失败，稍后重试')
    }
  }

  async function handleLink(task: TaskWithProgress): Promise<void> {
    if (!id) return
    setActionError(null)
    try {
      const token =
        task.taskToken ?? (await issueToken.mutateAsync({ taskId: task.id, activityId: id })).taskToken
      const copied = await copyText(taskLink(token))
      if (copied) {
        setCopiedTaskId(task.id)
      } else {
        setActionError('复制失败，可以手动打开参与者链接')
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : '生成链接失败，稍后重试')
    }
  }

  const bundle = bundleQuery.data

  return (
    <section className="screen" id="screen-tasks" aria-label="任务列表">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <div className="head-top">
              <Link to={`/a/${id ?? ''}/info`} className="icon-btn" aria-label="返回活动详情">
                <BackIcon />
              </Link>
              <span className="crumb">任务列表</span>
            </div>
            <h1 className="h1">任务列表</h1>
            {bundle ? <p className="small muted tabular">共 {bundle.tasks.length} 项任务</p> : null}
          </header>
          <div className="rule" />

          {bundleQuery.isLoading ? (
            <div className="empty">
              <p>正在读取任务…</p>
            </div>
          ) : null}

          {bundleQuery.isError ? (
            <div className="empty">
              <p>读不到数据，稍后重试</p>
              <button type="button" className="btn btn-primary" onClick={() => void bundleQuery.refetch()}>
                重试
              </button>
            </div>
          ) : null}

          {bundle && bundle.tasks.length === 0 ? (
            <div className="empty">
              <p>还没有任务</p>
              <Link to={`/a/${bundle.activity.id}/ai`} className="btn btn-primary">
                AI 拆分工
              </Link>
            </div>
          ) : null}

          {bundle && bundle.tasks.length > 0 ? (
            <>
              <div className="task-list-edit">
                {bundle.tasks.map((task) => {
                  const unassigned = isTaskUnassigned(task)
                  const deleting = deleteTask.isPending && deleteTask.variables?.taskId === task.id
                  const issuing = issueToken.isPending && issueToken.variables?.taskId === task.id
                  return (
                    <div className="task-edit" key={task.id} data-status={toneFor(task)}>
                      <span className="num">#A-{String(task.seq).padStart(2, '0')}</span>
                      <span className="task-title">{task.title}</span>
                      <button
                        type="button"
                        className="task-toggle"
                        aria-label={`删除任务：${task.title}`}
                        disabled={deleting}
                        onClick={() => void handleDelete(task)}
                      >
                        <TrashIcon />
                      </button>
                      <div className="task-edit-meta">
                        <span className={`assignee${unassigned ? ' is-empty' : ''}`}>
                          {unassigned ? '——' : task.assigneeName}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-compact"
                          disabled={issuing}
                          onClick={() => void handleLink(task)}
                        >
                          {issuing ? '生成中…' : copiedTaskId === task.id ? '已复制' : task.taskToken ? '复制链接' : '发链接'}
                        </button>
                        <span className="due tabular">{formatDue(task.dueAt)}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
              {actionError ? <p className="form-error">{actionError}</p> : null}
            </>
          ) : null}
        </div>
      </div>
      {bundle && bundle.tasks.length > 0 ? (
        <NudgeSlip activityId={bundle.activity.id} unassigned={summarizeTasks(bundle.tasks).unassigned} />
      ) : null}
    </section>
  )
}
