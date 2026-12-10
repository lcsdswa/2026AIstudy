import { formatDue, isUnassigned, taskTone, type TaskTone } from '@/lib/format'
import type { Task } from '@/lib/rpc'

const toneBorder: Record<TaskTone, string> = {
  late: 'border-l-[3px] border-l-late',
  soon: 'border-l-[3px] border-l-soon',
  done: '',
  neutral: '',
}

// 高 56、无卡片、底部 1px line、左起 28px 编号栏
export default function TaskRow({ task }: { task: Task }) {
  const tone = taskTone(task)
  const struck = tone === 'done'

  return (
    <li className={`flex h-14 items-center gap-3 border-b border-line pl-2 ${toneBorder[tone]}`}>
      <span className="task-no w-14 shrink-0">#{String(task.seq).padStart(2, '0')}</span>
      <span className={`flex-1 truncate text-[15px] ${struck ? 'text-ink-soft line-through' : 'text-ink'}`}>
        {task.title}
      </span>
      <span className={`w-16 shrink-0 truncate text-[13px] ${isUnassigned(task.assignee_name) ? 'text-muted' : 'text-ink-soft'}`}>
        {isUnassigned(task.assignee_name) ? '——' : task.assignee_name}
      </span>
      <span className="tabular w-24 shrink-0 whitespace-nowrap text-right text-[13px] text-ink-soft">
        {formatDue(task.due_at)}
      </span>
    </li>
  )
}
