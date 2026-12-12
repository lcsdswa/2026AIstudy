import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  readOwnerToken,
  useActivities,
  useDeleteActivity,
  useMarkMessagesRead,
  useMessages,
  useMyTasks,
} from '@/hooks/useDataSource'
import { useAuth } from '@/hooks/useAuth'
import { AiAssistant } from '@/components/AiAssistant'
import { formatDue } from '@/lib/format'
import type { ActivitySummary, MyTask } from '@/lib/dataTypes'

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

function BellIcon() {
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
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21a2 2 0 0 0 4 0" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg
      className="od-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

function hasEnded(activity: ActivitySummary): boolean {
  if (activity.status === 'archived') return true
  return activity.endsAt !== null && new Date(activity.endsAt).getTime() <= Date.now()
}

function myTaskStatus(task: MyTask): string {
  if (task.status === 'done') return '已通过'
  if (task.reviewNote) return '已退回'
  if (task.status === 'submitted') return '待验收'
  return '待提交'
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
  const messagesQuery = useMessages()
  const myTasksQuery = useMyTasks()
  const markMessagesRead = useMarkMessagesRead()
  const deleteActivity = useDeleteActivity()
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [showMessages, setShowMessages] = useState(false)

  const messages = messagesQuery.data ?? []
  const myTasks = myTasksQuery.data ?? []
  const unread = messages.filter((message) => message.readAt === null).length

  function openMessages(): void {
    setShowMessages(true)
    if (unread > 0) {
      void markMessagesRead.mutateAsync(
        messages.filter((message) => message.readAt === null).map((message) => message.id),
      )
    }
  }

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
    // 有创建者账号时只认账号；没有账号的历史活动才回退到本机 ownerToken
    const owned =
      activity.ownerUserId != null
        ? user !== null && activity.ownerUserId === user.id
        : readOwnerToken(activity.id) !== ''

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
          <header className="scr-head home-head">
            <div>
              <h1 className="h1">我的活动</h1>
              {user !== null ? <p className="small muted">{user.name} · {user.studentId}</p> : null}
            </div>
            <div className="home-head-actions">
              <button
                type="button"
                className="btn btn-ghost btn-compact"
                onClick={logout}
              >
                退出
              </button>
              <button
                type="button"
                className="icon-btn message-btn"
                aria-label={`消息，${unread} 条未读`}
                onClick={openMessages}
              >
                <BellIcon />
                {unread > 0 ? (
                  <span className="message-badge">{unread > 99 ? '99+' : unread}</span>
                ) : null}
              </button>
            </div>
          </header>
          <div className="rule" />

          {activitiesQuery.isLoading ? (
            <div className="empty">
              <p>正在读取活动…</p>
            </div>
          ) : null}

          {activitiesQuery.isError ? (
            <div className="empty">
              <p>
                {activitiesQuery.error instanceof Error
                  ? activitiesQuery.error.message
                  : '数据异常，请稍后重试'}
              </p>
              <button type="button" className="btn btn-primary" onClick={() => void activitiesQuery.refetch()}>
                重试
              </button>
            </div>
          ) : null}

          {activitiesQuery.isSuccess && activities.length === 0 && myTasks.length === 0 ? (
            <div className="empty">
              <p>还没有活动</p>
            </div>
          ) : null}

          {myTasks.length > 0 ? (
            <section className="home-sec" aria-label="我的分工">
              <div className="home-sec-head">
                <h2 className="h2">我的分工</h2>
              </div>
              <ul className="msg-list">
                {myTasks.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      className="msg-item"
                      onClick={() => navigate(`/task/${task.id}`)}
                    >
                      <span className="msg-title">{task.title}</span>
                      <span className="msg-meta">
                        {task.activityTitle}
                        {task.departmentName !== null ? ` · ${task.departmentName}` : ''} ·{' '}
                        {myTaskStatus(task)}
                        {task.dueAt !== null ? ` · 截止 ${formatDue(task.dueAt)}` : ''}
                      </span>
                      {task.reviewNote !== null && task.reviewNote !== '' ? (
                        <span className="msg-time">退回原因：{task.reviewNote}</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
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

      <AiAssistant />

      {showMessages ? (
        <div className="layer" role="dialog" aria-modal="true" aria-label="消息">
          <button
            type="button"
            className="layer-veil"
            aria-label="关闭"
            onClick={() => setShowMessages(false)}
          />
          <div className="sheet">
            <header className="sheet-head">
              <div className="sheet-title">
                <span className="crumb">消息</span>
                <h2 className="h2">我的消息</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="关闭"
                onClick={() => setShowMessages(false)}
              >
                <CloseIcon />
              </button>
            </header>
            <div className="sheet-body">
              {messages.length === 0 ? (
                <p className="group-empty">暂无新消息</p>
              ) : (
                <ul className="msg-list">
                  {messages.map((message) => (
                    <li key={message.id}>
                      <button
                        type="button"
                        className="msg-item"
                        onClick={() => {
                          setShowMessages(false)
                          navigate(
                            message.type === 'upload'
                              ? `/a/${message.activityId}/info?task=${message.taskId}`
                              : `/task/${message.taskId}`,
                          )
                        }}
                      >
                        <span className="msg-title">{message.title}</span>
                        <span className="msg-meta">
                          {message.activityTitle} · {message.taskTitle}
                        </span>
                        {message.body !== null && message.body !== '' ? (
                          <span className="msg-time">{message.body}</span>
                        ) : null}
                        <span className="msg-time tabular">{formatDue(message.createdAt)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {flashText ? (
        <div className="copy-toast" role="status" aria-live="polite">
          {flashText}
        </div>
      ) : null}
    </section>
  )
}
