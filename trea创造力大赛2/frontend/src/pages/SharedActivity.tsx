import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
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

/** 活动链接：未参与的人也能只读查看，但不能进行任何操作 */
export default function SharedActivity() {
  const [params] = useSearchParams()
  const shared = useMemo(() => decodeActivityShare(params.get('d') ?? ''), [params])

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


    </section>
  )
}
