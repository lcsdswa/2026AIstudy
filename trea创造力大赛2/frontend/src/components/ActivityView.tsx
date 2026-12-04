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
  onOpenTask,
}: {
  task: TaskWithProgress
  onOpenTask?: (task: TaskWithProgress) => void
}) {
  const tone = rowTone(task)
  const unassigned = isTaskUnassigned(task)
  const attachmentCount = task.attachments?.length ?? 0
  const rejected = task.status !== 'done' && Boolean(task.reviewNote)

  const main = (
    <>
      <span className="task-title">{task.title}</span>
      {rejected ? <span className="flag flag-late">已退回</span> : null}
      {task.status === 'submitted' ? <span className="flag flag-soon">待验收</span> : null}
      {tone === 'late' ? <span className="flag flag-late">逾期</span> : null}
      {tone === 'soon' ? <span className="flag flag-soon">临期</span> : null}
      {attachmentCount > 0 ? <span className="task-material">材料 {attachmentCount}</span> : null}
    </>
  )

  return (
    <li className={`task-row${onOpenTask ? ' has-accept' : ''}`} data-status={tone}>
      {onOpenTask ? (
        <button type="button" className="task-main task-open" onClick={() => onOpenTask(task)}>
          {main}
        </button>
      ) : (
        <div className="task-main">{main}</div>
      )}
      <span className={`assignee${unassigned ? ' is-empty' : ''}`}>{unassigned ? '' : task.assigneeName}</span>
      {onOpenTask ? (
        task.status === 'done' ? (
          <span className="task-accepted">已验收</span>
        ) : (
          <button type="button" className="task-accept" onClick={() => onOpenTask(task)}>
            审核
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
  onOpenTask,
}: {
  bundle: ActivityBundle
  onOpenTask?: (task: TaskWithProgress) => void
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
                  onOpenTask={onOpenTask}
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
