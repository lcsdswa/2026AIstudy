import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { TaskGroups } from '@/components/ActivityView'
import { TaskReviewSheet } from '@/components/TaskReviewSheet'
import type { ActivityKind } from '@/lib/dataTypes'
import { copyText } from '@/lib/clipboard'
import { formatDue } from '@/lib/format'
import { encodeActivityShare } from '@/lib/share'
import { readOwnerToken, useActivityBundle } from '@/hooks/useDataSource'
import { useAuth } from '@/hooks/useAuth'

const KIND_LABELS: Record<ActivityKind, string> = {
  gala: '晚会',
  contest: '比赛',
  lecture: '讲座',
  recruit: '招新',
  practice: '团建',
}

function BackIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

export default function ActivityDetail() {
  const { id } = useParams<{ id: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const taskParam = searchParams.get('task')
  const bundleQuery = useActivityBundle(id, { poll: true })
  const bundle = bundleQuery.data
  const { user } = useAuth()
  const [toast, setToast] = useState<string | null>(null)
  const [reviewTaskId, setReviewTaskId] = useState<string | null>(taskParam)
  const toastTimer = useRef<number | null>(null)

  // 从首页消息点进来时直接打开对应分工的审核面板
  useEffect(() => {
    if (taskParam !== null) setReviewTaskId(taskParam)
  }, [taskParam])

  function closeReview(): void {
    setReviewTaskId(null)
    if (taskParam !== null) setSearchParams({}, { replace: true })
  }

  function showToast(text: string): void {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    setToast(text)
    toastTimer.current = window.setTimeout(() => setToast(null), 1800)
  }

  // 只有本机创建者（总负责人）能看到修改入口，参与者只能查看
  const isOwner = Boolean(
    bundle &&
      bundle.activity.imported !== true &&
      (bundle.activity.ownerUserId != null
        ? user !== null && bundle.activity.ownerUserId === user.id
        : readOwnerToken(bundle.activity.id) === bundle.activity.ownerToken),
  )
  const ended = Boolean(
    bundle &&
      (bundle.activity.status === 'archived' ||
        (bundle.activity.endsAt !== null && new Date(bundle.activity.endsAt).getTime() <= Date.now())),
  )
  const canAccept = isOwner && !ended
  const reviewTask =
    bundle && reviewTaskId ? (bundle.tasks.find((task) => task.id === reviewTaskId) ?? null) : null

  async function handleShare(): Promise<void> {
    if (!bundle) return
    const base = window.location.href.split('#')[0]
    const payload = encodeURIComponent(encodeActivityShare(bundle))
    const link = `${base}#/share?d=${payload}`
    const copied = await copyText(link)
    showToast(copied ? '复制成功' : '复制失败，请手动复制链接')
  }

  return (
    <section className="screen" id="screen-info" aria-label="活动详情">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <div className="head-top">
              <Link to="/" className="icon-btn" aria-label="返回我的活动">
                <BackIcon />
              </Link>
            </div>
            <h1 className="display">{bundle ? bundle.activity.title : '活动详情'}</h1>
          </header>
          <div className="rule" />

          {bundleQuery.isLoading ? (
            <div className="empty">
              <p>正在读取活动…</p>
            </div>
          ) : null}

          {bundleQuery.isError ? (
            <div className="empty">
              <p>数据异常，请稍后重试</p>
              <button type="button" className="btn btn-primary" onClick={() => void bundleQuery.refetch()}>
                重试
              </button>
            </div>
          ) : null}

          {bundle ? (
            <>
              <div className="info-list">
                <div className="info-row">
                  <span className="info-label">活动类型</span>
                  <span className="info-value">{KIND_LABELS[bundle.activity.kind]}</span>
                </div>
                {bundle.activity.ownerName ? (
                  <div className="info-row">
                    <span className="info-label">总负责人</span>
                    <span className="info-value">{bundle.activity.ownerName}</span>
                  </div>
                ) : null}
                <div className="info-row">
                  <span className="info-label">开始时间</span>
                  <span className="info-value tabular">{formatDue(bundle.activity.startsAt)}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">结束时间</span>
                  <span className="info-value tabular">{formatDue(bundle.activity.endsAt)}</span>
                </div>
                {bundle.activity.note ? (
                  <div className="info-row">
                    <span className="info-label">特殊要求</span>
                    <span className="info-value">{bundle.activity.note}</span>
                  </div>
                ) : null}
              </div>

              <section className="info-sec" aria-label="参与部门">
                <h2 className="h2">参与部门</h2>
                {bundle.departments.length === 0 ? (
                  <p className="group-empty">这场活动还没有部门</p>
                ) : (
                  <ul className="info-depts">
                    {bundle.departments.map((department) => (
                      <li className="info-dept" key={department.id}>
                        <span>{department.name}</span>
                        <span className="tabular muted">{department.headcount ?? 0} 人</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="info-sec" aria-label="分工明细">
                <h2 className="h2">分工明细</h2>
                {bundle.tasks.length === 0 ? (
                  <p className="group-empty">还没有分工</p>
                ) : (
                  <TaskGroups
                    bundle={bundle}
                    onOpenTask={isOwner ? (task) => setReviewTaskId(task.id) : undefined}
                  />
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>

      {bundle ? (
        <footer className="action-bar">
          <div className="action-inner">
            <button
              type="button"
              className="btn btn-primary od-fill"
              onClick={() => void handleShare()}
            >
              {toast === '复制成功' ? '已复制' : '复制活动链接'}
            </button>
          </div>
        </footer>
      ) : null}

      {bundle && reviewTask ? (
        <TaskReviewSheet
          task={reviewTask}
          activityId={bundle.activity.id}
          canReview={canAccept}
          onClose={closeReview}
          onToast={showToast}
        />
      ) : null}

      {toast ? (
        <div className="copy-toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </section>
  )
}
