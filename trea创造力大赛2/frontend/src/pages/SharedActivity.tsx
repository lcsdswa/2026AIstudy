import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { readOwnerToken, useActivities, useImportActivity } from '@/hooks/useDataSource'
import { formatDue } from '@/lib/format'
import { decodeActivityShare } from '@/lib/share'
import type { ActivityKind } from '@/lib/dataTypes'

const KIND_LABELS: Record<ActivityKind, string> = {
  gala: '晚会',
  contest: '比赛',
  lecture: '讲座',
  recruit: '招新',
  practice: '团建',
}

/** 参与者打开的活动链接：只读查看，也可添加到自己的活动列表 */
export default function SharedActivity() {
  const [params] = useSearchParams()
  const shared = useMemo(() => decodeActivityShare(params.get('d') ?? ''), [params])
  const navigate = useNavigate()
  const importActivity = useImportActivity()
  const activitiesQuery = useActivities()
  const [importError, setImportError] = useState<string | null>(null)

  // 自己创建的活动不能再次加入
  const ownActivity = shared
    ? (activitiesQuery.data ?? []).find(
        (activity) =>
          readOwnerToken(activity.id) !== '' &&
          (shared.activityId !== undefined
            ? activity.id === shared.activityId
            : activity.title === shared.title &&
              activity.startsAt === shared.startsAt &&
              activity.endsAt === shared.endsAt),
      )
    : undefined

  async function handleAdd(): Promise<void> {
    if (!shared || ownActivity) return
    setImportError(null)
    try {
      const result = await importActivity.mutateAsync({
        sourceActivityId: shared.activityId,
        title: shared.title,
        kind: shared.kind,
        startsAt: shared.startsAt,
        endsAt: shared.endsAt,
        note: shared.note,
        departments: shared.departments,
        tasks: shared.tasks,
      })
      navigate(`/a/${result.activityId}/info`)
    } catch (error) {
      setImportError('数据异常，请稍后重试')
    }
  }

  return (
    <section className="screen" id="screen-shared" aria-label="活动详情">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <h1 className="display">{shared ? shared.title : '活动详情'}</h1>
          </header>
          <div className="rule" />

          {shared === null ? (
            <div className="empty">
              <p>链接无效或已损坏，请联系活动总负责人重新发送</p>
            </div>
          ) : null}

          {shared ? (
            <>
              <div className="info-list">
                <div className="info-row">
                  <span className="info-label">活动类型</span>
                  <span className="info-value">{KIND_LABELS[shared.kind]}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">开始时间</span>
                  <span className="info-value tabular">{formatDue(shared.startsAt)}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">结束时间</span>
                  <span className="info-value tabular">{formatDue(shared.endsAt)}</span>
                </div>
                {shared.note ? (
                  <div className="info-row">
                    <span className="info-label">特殊要求</span>
                    <span className="info-value">{shared.note}</span>
                  </div>
                ) : null}
              </div>

              <section className="info-sec" aria-label="参与部门">
                <h2 className="h2">参与部门</h2>
                {shared.departments.length === 0 ? (
                  <p className="group-empty">这场活动还没有部门</p>
                ) : (
                  <ul className="info-depts">
                    {shared.departments.map((department) => (
                      <li className="info-dept" key={department.name}>
                        <span>{department.name}</span>
                        <span className="tabular muted">{department.headcount ?? 0} 人</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="info-sec" aria-label="分工明细">
                <h2 className="h2">分工明细</h2>
                {shared.tasks.length === 0 ? (
                  <p className="group-empty">还没有分工</p>
                ) : (
                  <ul className="info-depts">
                    {shared.tasks.map((task, index) => {
                      const department =
                        task.departmentIndex !== null
                          ? shared.departments[task.departmentIndex]
                          : undefined
                      return (
                        <li className="info-dept" key={`${task.title}-${index}`}>
                          <span>
                            {department ? `${department.name} · ` : ''}
                            {task.title}
                          </span>
                          <span className="muted">
                            {task.assigneeNames.length > 0 ? task.assigneeNames.join('、') : '未分配'}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>

      {shared ? (
        <footer className="action-bar">
          <div className="action-inner">
            {importError ? <p className="form-error">{importError}</p> : null}
            {ownActivity ? (
              <Link to={`/a/${ownActivity.id}/info`} className="btn btn-primary od-fill">
                查看活动
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn-primary od-fill"
                disabled={importActivity.isPending}
                onClick={() => void handleAdd()}
              >
                {importActivity.isPending ? '添加中…' : '添加到我的活动'}
              </button>
            )}
          </div>
        </footer>
      ) : null}
    </section>
  )
}
