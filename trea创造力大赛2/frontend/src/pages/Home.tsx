import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  readOwnerToken,
  useActivities,
  useDeleteActivity,
} from '@/hooks/useDataSource'
import type { ActivitySummary } from '@/lib/dataTypes'

function ChevronIcon() {
  return (
    <svg
      className="od-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 5l7 7-7 7" />
    </svg>
  )
}

function PencilIcon() {
  return (
    <svg
      className="od-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 20h4l10-10-4-4L4 16v4z" />
      <path d="M13.5 5.5l4 4" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg
      className="od-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16" />
      <path d="M9 7V5h6v2" />
      <path d="M6 7l1 12h10l1-12" />
    </svg>
  )
}

function hasEnded(activity: ActivitySummary): boolean {
  if (activity.status === 'archived') return true
  return activity.endsAt !== null && new Date(activity.endsAt).getTime() <= Date.now()
}

function ActivityRow({
  activity,
  actions,
}: {
  activity: ActivitySummary
  actions?: ReactNode
}) {
  const { done, total, unassigned, late } = activity.stats
  const ended = hasEnded(activity)
  const target = ended ? `/a/${activity.id}/archive` : `/a/${activity.id}/info`

  return (
    <div className="activity-item">
      <Link to={target} className="activity-row">
        <span className="activity-main">
          <span className="activity-title">{activity.title}</span>
          <span className="activity-meta tabular">
            {total} 项 · {unassigned} 项还没人接{late > 0 ? ` · ${late} 项逾期` : ''}
          </span>
          <span className="activity-status tabular">
            {ended ? `${done} 项已完成，已结束` : `${done} / ${total} 已完成`}
          </span>
        </span>
        <span className="activity-go">
          <ChevronIcon />
        </span>
      </Link>
      {actions ? <span className="activity-actions">{actions}</span> : null}
    </div>
  )
}

export default function Home() {
  const activitiesQuery = useActivities()
  const deleteActivity = useDeleteActivity()
  const location = useLocation()
  const navigate = useNavigate()

  const flash = (location.state as { flash?: string } | null)?.flash ?? null
  const [flashText, setFlashText] = useState<string | null>(null)

  // 保存修改后回到首页显示一次提示，随后淡出
  useEffect(() => {
    if (!flash) return
    setFlashText(flash)
    navigate(location.pathname, { replace: true, state: null })
  }, [flash, location.pathname, navigate])

  useEffect(() => {
    if (flashText === null) return
    const timer = window.setTimeout(() => setFlashText(null), 1800)
    return () => window.clearTimeout(timer)
  }, [flashText])

  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  const activities = activitiesQuery.data ?? []
  const active = activities.filter((activity) => !hasEnded(activity))
  const archived = activities.filter((activity) => hasEnded(activity))

  async function confirmDelete(activityId: string): Promise<void> {
    await deleteActivity.mutateAsync(activityId)
    setConfirmingId(null)
  }

  function renderActive(activity: ActivitySummary): ReactNode {
    // 只有本机创建活动时保存了 ownerToken 的总负责人才能修改
    const owned = readOwnerToken(activity.id) !== ''

    if (confirmingId === activity.id) {
      return (
        <div className="activity-confirm" key={activity.id}>
          <p>删除后不可恢复，确认删除这场活动？</p>
          <button
            type="button"
            className="btn btn-danger btn-compact"
            disabled={deleteActivity.isPending}
            onClick={() => void confirmDelete(activity.id)}
          >
            确认删除
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-compact"
            onClick={() => setConfirmingId(null)}
          >
            取消
          </button>
        </div>
      )
    }

    return (
      <ActivityRow
        key={activity.id}
        activity={activity}
        actions={
          owned ? (
            <>
              <Link
                to={`/a/${activity.id}/edit`}
                className="icon-btn"
                aria-label={`修改 ${activity.title}`}
              >
                <PencilIcon />
              </Link>
              <button
                type="button"
                className="icon-btn"
                aria-label={`删除 ${activity.title}`}
                onClick={() => setConfirmingId(activity.id)}
              >
                <TrashIcon />
              </button>
            </>
          ) : undefined
        }
      />
    )
  }

  return (
    <section className="screen" id="screen-home" aria-label="我的活动">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <h1 className="h1">我的活动</h1>
          </header>
          <div className="rule" />

          {activitiesQuery.isLoading ? (
            <div className="empty">
              <p>正在读取活动…</p>
            </div>
          ) : null}

          {activitiesQuery.isError ? (
            <div className="empty">
              <p>数据异常，请稍后重试</p>
              <button type="button" className="btn btn-primary" onClick={() => void activitiesQuery.refetch()}>
                重试
              </button>
            </div>
          ) : null}

          {activitiesQuery.isSuccess && activities.length === 0 ? (
            <div className="empty">
              <p>还没有活动</p>
            </div>
          ) : null}

          {activities.length > 0 ? (
            <>
              <section className="home-sec" aria-label="进行中的活动">
                <div className="home-sec-head">
                  <h2 className="h2">进行中</h2>
                </div>
                <div className="home-list">
                  {active.length === 0 ? <p className="group-empty">暂无进行中的活动</p> : null}
                  {active.map((activity) => renderActive(activity))}
                </div>
              </section>

              <section className="home-sec" aria-label="已经结束的活动">
                <div className="home-sec-head">
                  <h2 className="h2">已经结束</h2>
                </div>
                <div className="home-list">
                  {archived.length === 0 ? <p className="group-empty">暂无已结束的活动</p> : null}
                  {archived.map((activity) => (
                    <ActivityRow key={activity.id} activity={activity} />
                  ))}
                </div>
              </section>
            </>
          ) : null}
        </div>
      </div>
      <footer className="action-bar">
        <div className="action-inner">
          <Link to="/join" className="btn btn-ghost">
            加入活动
          </Link>
          <Link to="/new" className="btn btn-primary od-fill">
            新建活动
          </Link>
        </div>
      </footer>

      {flashText ? (
        <div className="copy-toast" role="status" aria-live="polite">
          {flashText}
        </div>
      ) : null}
    </section>
  )
}
