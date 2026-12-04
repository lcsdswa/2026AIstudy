import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  readOwnerToken,
  useActivityBundle,
  useDeleteTask,
  useUpsertTask,
} from '@/hooks/useDataSource'
import { useAuth } from '@/hooks/useAuth'
import type { Department, TaskWithProgress } from '@/lib/dataTypes'

function BackIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

function DeleteIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16" />
      <path d="M9 7V5h6v2" />
      <path d="M6 7l1 12h10l1-12" />
    </svg>
  )
}

interface AssigneeRow {
  key: number
  name: string
}

interface DraftRow {
  key: number
  title: string
  assignees: AssigneeRow[]
}

let rowSeed = 0

function nextKey(): number {
  rowSeed += 1
  return rowSeed
}

function makeAssignee(): AssigneeRow {
  return { key: nextKey(), name: '' }
}

function makeRows(count: number): DraftRow[] {
  return Array.from({ length: count }, () => ({
    key: nextKey(),
    title: '',
    assignees: [makeAssignee()],
  }))
}

function namesOf(row: DraftRow): string[] {
  const names = row.assignees.map((assignee) => assignee.name.trim()).filter((name) => name !== '')
  return Array.from(new Set(names))
}

export default function AiConfirm() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  // 从「修改活动」进入时，完成分工后是保存修改而不是发布新活动
  const isEditing = Boolean((location.state as { mode?: string } | null)?.mode === 'edit')
  const bundleQuery = useActivityBundle(id)
  const upsertTask = useUpsertTask()
  const deleteTask = useDeleteTask()
  const { user } = useAuth()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [rows, setRows] = useState<DraftRow[]>([])
  const [edits, setEdits] = useState<Record<string, string>>({})
  /** 已保存分工的负责人编辑态：taskId -> 负责人行 */
  const [taskAssignees, setTaskAssignees] = useState<Record<string, AssigneeRow[]>>({})
  const [formError, setFormError] = useState<string | null>(null)
  /** 修改活动时，至少成功保存过一次分工后才允许提交「保存修改」 */
  const [savedDivision, setSavedDivision] = useState(false)
  const panelRef = useRef<HTMLElement | null>(null)

  const bundle = bundleQuery.data
  // 只有本机创建者（总负责人）可以修改分工
  const isOwner = Boolean(
    bundle &&
      (bundle.activity.ownerUserId != null
        ? user !== null && bundle.activity.ownerUserId === user.id
        : readOwnerToken(bundle.activity.id) === bundle.activity.ownerToken),
  )
  const selectedDepartment = bundle
    ? bundle.departments.find((department) => department.id === selectedId) ?? null
    : null

  const departmentTasks = useMemo<TaskWithProgress[]>(() => {
    if (!bundle || !selectedId) return []
    return bundle.tasks.filter((task) => task.departmentId === selectedId)
  }, [bundle, selectedId])

  // 已保存分工的负责人回填成可编辑行
  useEffect(() => {
    setTaskAssignees((current) => {
      let changed = false
      const next: Record<string, AssigneeRow[]> = { ...current }
      for (const task of departmentTasks) {
        if (next[task.id]) continue
        const names = task.assigneeNames && task.assigneeNames.length > 0
          ? task.assigneeNames
          : task.assigneeName
            ? [task.assigneeName]
            : []
        next[task.id] = names.length > 0 ? names.map((name) => ({ key: nextKey(), name })) : [makeAssignee()]
        changed = true
      }
      return changed ? next : current
    })
  }, [departmentTasks])

  function taskAssigneeNames(taskId: string): string[] {
    const list = taskAssignees[taskId] ?? []
    const names = list.map((assignee) => assignee.name.trim()).filter((name) => name !== '')
    return Array.from(new Set(names))
  }

  function openDepartment(department: Department): void {
    setSelectedId(department.id)
    setRows(makeRows(1))
    setEdits({})
    setFormError(null)
  }

  function updateRow(key: number, patch: Partial<DraftRow>): void {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  function updateAssignee(rowKey: number, assigneeKey: number, name: string): void {
    setRows((current) =>
      current.map((row) =>
        row.key === rowKey
          ? {
              ...row,
              assignees: row.assignees.map((assignee) =>
                assignee.key === assigneeKey ? { ...assignee, name } : assignee,
              ),
            }
          : row,
      ),
    )
  }

  async function persistFilledRows(): Promise<number> {
    if (!id || !selectedDepartment) return 0
    const filledRows = rows.filter((row) => row.title.trim() !== '')

    for (const row of filledRows) {
      const names = namesOf(row)
      await upsertTask.mutateAsync({
        activityId: id,
        departmentId: selectedDepartment.id,
        title: row.title.trim(),
        assigneeNames: names,
        assigneeName: names.length > 0 ? names[0] : null,
      })
    }

    return filledRows.length
  }

  async function addTaskRow(): Promise<void> {
    if (!selectedDepartment) return
    setFormError(null)

    const filledRows = rows.filter((row) => row.title.trim() !== '')
    const missingAssignee = filledRows.some((row) => namesOf(row).length === 0)
    if (missingAssignee) {
      setFormError('每条分工至少填一位负责人')
      return
    }

    try {
      await persistFilledRows()
      setRows(makeRows(1))
    } catch (error) {
      setFormError('数据异常，请稍后重试')
    }
  }

  async function saveDivision(): Promise<void> {
    if (!id || !selectedDepartment) return
    setFormError(null)

    const changedTasks = departmentTasks.filter((task) => {
      const nextTitle = edits[task.id]
      const titleChanged = nextTitle !== undefined && nextTitle.trim() !== task.title
      const originalNames = task.assigneeNames && task.assigneeNames.length > 0
        ? task.assigneeNames
        : task.assigneeName
          ? [task.assigneeName]
          : []
      const namesChanged = originalNames.join('\u0000') !== taskAssigneeNames(task.id).join('\u0000')
      return titleChanged || namesChanged
    })
    const filledRows = rows.filter((row) => row.title.trim() !== '')

    if (changedTasks.length === 0 && filledRows.length === 0) {
      setFormError('还没填分工内容')
      return
    }

    if (filledRows.some((row) => namesOf(row).length === 0)) {
      setFormError('每条分工至少填一位负责人')
      return
    }

    if (changedTasks.some((task) => taskAssigneeNames(task.id).length === 0)) {
      setFormError('每条分工至少填一位负责人')
      return
    }

    // 部门负责人去重后必须与新建活动时填写的人数完全一致
    const requiredPeople = selectedDepartment.headcount ?? 0
    const uniqueNames = new Set<string>()
    for (const task of departmentTasks) {
      for (const name of taskAssigneeNames(task.id)) uniqueNames.add(name)
    }
    for (const row of filledRows) {
      for (const name of namesOf(row)) uniqueNames.add(name)
    }
    if (requiredPeople > 0 && uniqueNames.size !== requiredPeople) {
      setFormError(
        uniqueNames.size < requiredPeople
          ? `负责人数不足：需要 ${requiredPeople} 位，当前 ${uniqueNames.size} 位`
          : `负责人数超出：需要 ${requiredPeople} 位，当前 ${uniqueNames.size} 位`,
      )
      return
    }

    try {
      for (const task of changedTasks) {
        const nextTitle = (edits[task.id] ?? task.title).trim()
        if (nextTitle === '') {
          setFormError('任务标题不能为空，可以直接删除这一条')
          return
        }
        const names = taskAssigneeNames(task.id)
        await upsertTask.mutateAsync({
          id: task.id,
          activityId: id,
          departmentId: selectedDepartment.id,
          title: nextTitle,
          assigneeNames: names,
          assigneeName: names.length > 0 ? names[0] : null,
        })
      }

      await persistFilledRows()

      setSavedDivision(true)
      setSelectedId(null)
      setRows([])
      setEdits({})
      setTaskAssignees({})
    } catch (error) {
      setFormError('数据异常，请稍后重试')
    }
  }

  async function removeTask(taskId: string): Promise<void> {
    if (!id) return
    setFormError(null)
    try {
      await deleteTask.mutateAsync({ taskId, activityId: id })
      // 删除后序号会重排，编辑焦点回到第 1 条分工
      window.setTimeout(() => {
        panelRef.current?.querySelector<HTMLInputElement>('.division-block-tasks input')?.focus()
      }, 60)
    } catch (error) {
      setFormError('数据异常，请稍后重试')
    }
  }

  const loading = bundleQuery.isLoading

  // 各部门已填的负责人去重计数（只算已落库的分工）
  const departmentFilled = useMemo(() => {
    const map = new Map<string, number>()
    for (const department of bundle?.departments ?? []) {
      const names = new Set<string>()
      for (const task of bundle?.tasks ?? []) {
        if (task.departmentId !== department.id) continue
        const list =
          task.assigneeNames && task.assigneeNames.length > 0
            ? task.assigneeNames
            : task.assigneeName
              ? [task.assigneeName]
              : []
        for (const name of list) {
          const value = name.trim()
          if (value !== '') names.add(value)
        }
      }
      map.set(department.id, names.size)
    }
    return map
  }, [bundle])

  // 当前打开部门的实时人数：已落库分工的编辑态 + 未保存的新行
  const currentDepartmentFilled = useMemo(() => {
    if (!selectedDepartment) return 0
    const names = new Set<string>()
    for (const task of departmentTasks) {
      for (const name of taskAssigneeNames(task.id)) names.add(name)
    }
    for (const row of rows) {
      if (row.title.trim() === '') continue
      for (const name of namesOf(row)) names.add(name)
    }
    return names.size
  }, [selectedDepartment, departmentTasks, taskAssignees, rows])

  const selectedNeed = selectedDepartment?.headcount ?? 0

  // 所有部门都至少有一项分工，且负责人数与新建活动时填写的人数完全一致后，才允许发布
  const allDepartmentsReady = Boolean(
    bundle &&
      bundle.departments.length > 0 &&
      bundle.departments.every((department) => {
        const hasTask = bundle.tasks.some((task) => task.departmentId === department.id)
        const matchedPeople = (departmentFilled.get(department.id) ?? 0) === (department.headcount ?? 0)
        return hasTask && matchedPeople
      }),
  )

  return (
    <section className="screen" id="screen-ai" aria-label="活动分工">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <div className="head-top">
              <Link
                to={isEditing ? `/a/${id ?? ''}/edit` : '/new'}
                state={isEditing ? undefined : { restore: true }}
                className="icon-btn"
                aria-label={isEditing ? '返回修改活动' : '返回新建活动'}
              >
                <BackIcon />
              </Link>
            </div>
            <h1 className="h1">活动分工</h1>
          </header>
          <div className="rule" />

          {loading ? (
            <div className="empty">
              <p>正在读取部门…</p>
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

          {bundle && !isOwner ? (
            <div className="empty">
              <p>只有总负责人可以修改活动分工</p>
              <Link to={`/a/${bundle.activity.id}/info`} className="btn btn-primary">
                查看活动
              </Link>
            </div>
          ) : null}

          {bundle && isOwner && bundle.departments.length === 0 ? (
            <div className="empty">
              <p>这场活动还没有部门</p>
              <Link to="/new" state={{ restore: true }} className="btn btn-primary">
                返回新建活动
              </Link>
            </div>
          ) : null}

          {bundle && isOwner && bundle.departments.length > 0 ? (
            <>
              <div className="field">
                <span className="label dept-label">选择部门</span>
                <div className="chips dept-chips" role="group" aria-label="部门列表">
                  {bundle.departments.map((department) => {
                    const count = bundle.tasks.filter((task) => task.departmentId === department.id).length
                    const filled = departmentFilled.get(department.id) ?? 0
                    const need = department.headcount ?? 0
                    return (
                      <button
                        type="button"
                        className="chip"
                        key={department.id}
                        aria-pressed={selectedId === department.id}
                        onClick={() => openDepartment(department)}
                      >
                        {department.name} · {filled}/{need} 人 · {count} 项
                        {filled !== need ? (
                          <span className="chip-flag">{filled < need ? '未分工完' : '人数超出'}</span>
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              </div>

              {selectedDepartment ? (
                <section className="division-panel" ref={panelRef} aria-label={`${selectedDepartment.name}分工`}>
                  <div className="home-sec-head">
                    <h2 className="h2">{selectedDepartment.name}</h2>
                    <span className="activity-meta tabular">
                      需 {selectedNeed} 人 · 已填 {currentDepartmentFilled} 人
                    </span>
                  </div>

                  {currentDepartmentFilled !== selectedNeed ? (
                    <p className="field-error">
                      {currentDepartmentFilled < selectedNeed
                        ? `负责人数不足：还需 ${selectedNeed - currentDepartmentFilled} 位`
                        : `负责人数超出 ${currentDepartmentFilled - selectedNeed} 位`}
                    </p>
                  ) : null}

                  <div className="division-block division-block-tasks">
                    <span className="label">分工</span>

                    {departmentTasks.length > 0 ? (
                      <div className="division-list">
                        {departmentTasks.map((task, index) => (
                          <div className="division-item" key={task.id}>
                            <div className="division-row">
                              <span className="num">{index + 1}.</span>
                              <input
                                className="input"
                                type="text"
                                aria-label={`第 ${index + 1} 项任务标题`}
                                value={edits[task.id] ?? task.title}
                                onChange={(event) => {
                                  const value = event.target.value
                                  setEdits((current) => ({ ...current, [task.id]: value }))
                                }}
                              />
                              <button
                                type="button"
                                className="icon-btn"
                                aria-label={`删除 ${task.title}`}
                                disabled={deleteTask.isPending}
                                onClick={() => void removeTask(task.id)}
                              >
                                <DeleteIcon />
                              </button>
                            </div>
                            <div className="division-assignees">
                              <span className="assignee-label">负责人</span>
                              {(taskAssignees[task.id] ?? []).map((assignee, memberIndex) => (
                                <span className="member-chip" key={assignee.key}>
                                  <input
                                    className="input input-sm"
                                    type="text"
                                    autoComplete="off"
                                   
                                    aria-label={`第 ${index + 1} 条分工第 ${memberIndex + 1} 位负责人`}
                                    value={assignee.name}
                                    onChange={(event) => {
                                      const value = event.target.value
                                      setTaskAssignees((current) => ({
                                        ...current,
                                        [task.id]: (current[task.id] ?? []).map((one) =>
                                          one.key === assignee.key ? { ...one, name: value } : one,
                                        ),
                                      }))
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="icon-btn icon-btn-sm"
                                    aria-label={`删除第 ${index + 1} 条分工的一位负责人`}
                                    onClick={() => {
                                      setTaskAssignees((current) => ({
                                        ...current,
                                        [task.id]: (current[task.id] ?? []).filter((one) => one.key !== assignee.key),
                                      }))
                                    }}
                                  >
                                    <DeleteIcon />
                                  </button>
                                </span>
                              ))}
                              <button
                                type="button"
                                className="chip chip-sm"
                                onClick={() => {
                                  setTaskAssignees((current) => ({
                                    ...current,
                                    [task.id]: [...(current[task.id] ?? []), makeAssignee()],
                                  }))
                                }}
                              >
                                添加负责人
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="group-empty">还没填分工，从下面开始写</p>
                    )}

                    <div className="division-list">
                      {rows.map((row, index) => (
                        <div className="division-item" key={row.key}>
                          <div className="division-row">
                            <span className="num">{departmentTasks.length + index + 1}.</span>
                            <input
                              className="input"
                              type="text"
                              autoComplete="off"
                             
                              aria-label={`第 ${index + 1} 条新分工标题`}
                              value={row.title}
                              onChange={(event) => updateRow(row.key, { title: event.target.value })}
                            />
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`删除第 ${index + 1} 条新分工`}
                              onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
                            >
                              <DeleteIcon />
                            </button>
                          </div>

                          <div className="division-assignees">
                            <span className="assignee-label">负责人</span>
                            {row.assignees.map((assignee) => (
                              <span className="member-chip" key={assignee.key}>
                                <input
                                  className="input input-sm"
                                  type="text"
                                  autoComplete="off"
                                 
                                  aria-label={`第 ${index + 1} 条分工的负责人`}
                                  value={assignee.name}
                                  onChange={(event) => updateAssignee(row.key, assignee.key, event.target.value)}
                                />
                                <button
                                  type="button"
                                  className="icon-btn icon-btn-sm"
                                  aria-label={`删除第 ${index + 1} 条分工的一位负责人`}
                                  onClick={() => {
                                    setRows((current) =>
                                      current.map((item) =>
                                        item.key === row.key
                                          ? {
                                              ...item,
                                              assignees: item.assignees.filter((one) => one.key !== assignee.key),
                                            }
                                          : item,
                                      ),
                                    )
                                  }}
                                >
                                  <DeleteIcon />
                                </button>
                              </span>
                            ))}
                            <button
                              type="button"
                              className="chip chip-sm"
                              onClick={() => {
                                setRows((current) =>
                                  current.map((item) =>
                                    item.key === row.key
                                      ? { ...item, assignees: [...item.assignees, makeAssignee()] }
                                      : item,
                                  ),
                                )
                              }}
                            >
                              添加负责人
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {formError ? <p className="form-error">{formError}</p> : null}

                    <div className="division-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-compact"
                        disabled={upsertTask.isPending}
                        onClick={() => void addTaskRow()}
                      >
                        添加分工
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-compact"
                        disabled={upsertTask.isPending}
                        onClick={() => void saveDivision()}
                      >
                        保存分工
                      </button>
                    </div>
                  </div>
                </section>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
      {allDepartmentsReady && isOwner && (!isEditing || savedDivision) ? (
        <footer className="action-bar">
          <div className="action-inner">
            <button
              type="button"
              className="btn btn-primary od-fill"
              onClick={() => navigate('/', isEditing ? { state: { flash: '修改成功' } } : undefined)}
            >
              {isEditing ? '保存修改' : '发布活动'}
            </button>
          </div>
        </footer>
      ) : null}
    </section>
  )
}
