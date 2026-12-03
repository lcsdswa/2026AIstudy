import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { TaskGroups } from '@/components/ActivityView'
import type { ActivityKind, TaskWithProgress } from '@/lib/dataTypes'
import { formatDue } from '@/lib/format'
import { encodeActivityShare } from '@/lib/share'
import { readOwnerToken, useAcceptTask, useActivityBundle } from '@/hooks/useDataSource'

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

/** 优先用剪贴板 API，file:// 等场景下退回 execCommand */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // 继续尝试兼容方案
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export default function ActivityDetail() {
  const { id } = useParams<{ id: string }>()
  const bundleQuery = useActivityBundle(id)
  const acceptTask = useAcceptTask()
  const bundle = bundleQuery.data
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | null>(null)

  function showToast(text: string): void {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    setToast(text)
    toastTimer.current = window.setTimeout(() => setToast(null), 1800)
  }

  // 只有本机创建者（总负责人）能看到修改入口，参与者只能查看
  const isOwner = Boolean(
    bundle &&
      bundle.activity.imported !== true &&
      readOwnerToken(bundle.activity.id) === bundle.activity.ownerToken,
  )
  const ended = Boolean(
    bundle &&
      (bundle.activity.status === 'archived' ||
        (bundle.activity.endsAt !== null && new Date(bundle.activity.endsAt).getTime() <= Date.now())),
  )
  const canAccept = isOwner && !ended

  async function handleAccept(task: TaskWithProgress): Promise<void> {
    if (!bundle) return
    try {
      await acceptTask.mutateAsync({ taskId: task.id, activityId: bundle.activity.id })
    } catch {
      showToast('数据异常，请稍后重试')
    }
  }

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
                    onAccept={canAccept ? (task) => void handleAccept(task) : undefined}
                    acceptingId={acceptTask.isPending ? (acceptTask.variables?.taskId ?? null) : null}
                  />
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>

      {bundle && isOwner ? (
        <footer className="action-bar">
          <div className="action-inner">
            <button
              type="button"
              className="btn btn-primary od-fill"
              onClick={() => void handleShare()}
            >
              {toast === '复制成功' ? '已复制' : '复制链接'}
            </button>
          </div>
        </footer>
      ) : null}

      {toast ? (
        <div className="copy-toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </section>
  )
}
