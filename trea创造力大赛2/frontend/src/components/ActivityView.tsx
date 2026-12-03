import ProgressRing from '@/components/ProgressRing'
import {
  isTaskComplete,
  isTaskUnassigned,
  summarizeTasks,
  type ActivityBundle,
  type TaskWithProgress,
} from '@/lib/dataTypes'
import { remainingDays } from '@/lib/format'

type RowTone = 'late' | 'soon' | 'done' | 'neutral'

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

function TaskRow({
  task,
  onAccept,
  accepting,
}: {
  task: TaskWithProgress
  onAccept?: (task: TaskWithProgress) => void
  accepting?: boolean
}) {
  const tone = rowTone(task)
  const unassigned = isTaskUnassigned(task)

  return (
    <li className={`task-row${onAccept ? ' has-accept' : ''}`} data-status={tone}>
      <span className="num">{taskNumber(task.seq)}</span>
      <div className="task-main">
        <span className="task-title">{task.title}</span>
        {tone === 'late' ? <span className="flag flag-late">逾期</span> : null}
        {tone === 'soon' ? <span className="flag flag-soon">临期</span> : null}
      </div>
      <span className={`assignee${unassigned ? ' is-empty' : ''}`}>{unassigned ? '' : task.assigneeName}</span>
      {onAccept ? (
        task.status === 'done' ? (
          <span className="task-accepted">已验收</span>
        ) : (
          <button
            type="button"
            className="task-accept"
            disabled={accepting}
            onClick={() => onAccept(task)}
          >
            {accepting ? '验收中' : '验收'}
          </button>
        )
      ) : null}
    </li>
  )
}

interface TaskGroup {
  key: string
  name: string
  tasks: TaskWithProgress[]
}

export function TaskGroups({
  bundle,
  onAccept,
  acceptingId,
}: {
  bundle: ActivityBundle
  onAccept?: (task: TaskWithProgress) => void
  acceptingId?: string | null
}) {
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
                <TaskRow
                  key={task.id}
                  task={task}
                  onAccept={onAccept}
                  accepting={acceptingId === task.id}
                />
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
