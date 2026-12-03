import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  saveOwnerToken,
  useCreateActivity,
} from '@/hooks/useDataSource'
import { clearNewDraft, readNewDraft, saveNewDraft } from '@/lib/newDraft'
import { composeDateTime, todayInput } from '@/lib/format'
import type { ActivityKind } from '@/lib/dataTypes'

const TYPE_OPTIONS: { label: string; value: ActivityKind }[] = [
  { label: '晚会', value: 'gala' },
  { label: '比赛', value: 'contest' },
  { label: '讲座', value: 'lecture' },
  { label: '招新', value: 'recruit' },
  { label: '团建', value: 'practice' },
]

interface DeptRow {
  name: string
  headcount: string
}

const MAX_DEPARTMENTS = 20

function resizeDeptRows(rows: DeptRow[], size: number): DeptRow[] {
  const next = rows.slice(0, size)
  while (next.length < size) next.push({ name: '', headcount: '' })
  return next
}

function toDepartmentInput(rows: DeptRow[]): { name: string; headcount: number | null }[] {
  return rows.map((row, index) => {
    const parsed = Number.parseInt(row.headcount, 10)
    return {
      name: row.name.trim() === '' ? `部门 ${index + 1}` : row.name.trim(),
      headcount: Number.isFinite(parsed) ? parsed : null,
    }
  })
}

function BackIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

export default function NewActivity() {
  const navigate = useNavigate()
  const location = useLocation()
  const createActivity = useCreateActivity()

  // 从「确认任务拆分」返回时还原草稿；从首页进入则是空白表单
  const draft = useMemo(() => {
    const state = location.state as { restore?: boolean } | null
    return state && state.restore === true ? readNewDraft() : null
  }, [location.state])

  // 从首页直接新建时清掉旧草稿，避免上次填的时间等残留
  useEffect(() => {
    const state = location.state as { restore?: boolean } | null
    if (!state || state.restore !== true) clearNewDraft()
  }, [location.state])

  const [name, setName] = useState(draft ? draft.name : '')
  const [kind, setKind] = useState<ActivityKind>(draft ? draft.kind : 'gala')
  const [deptCount, setDeptCount] = useState(draft ? draft.deptCount : '')
  const [deptRows, setDeptRows] = useState<DeptRow[]>(draft ? draft.deptRows : [])
  const [startDate, setStartDate] = useState(draft ? draft.startDate : todayInput())
  const [startHour, setStartHour] = useState(draft ? draft.startHour : '')
  const [startMinute, setStartMinute] = useState(draft ? draft.startMinute : '')
  const [endDate, setEndDate] = useState(draft ? draft.endDate : '')
  const [endHour, setEndHour] = useState(draft ? draft.endHour : '')
  const [endMinute, setEndMinute] = useState(draft ? draft.endMinute : '')
  const [extra, setExtra] = useState(draft ? draft.extra : '')
  const [nameError, setNameError] = useState(false)
  const [startsAtError, setStartsAtError] = useState(false)
  const [endsAtError, setEndsAtError] = useState(false)
  const [deptCountError, setDeptCountError] = useState(false)
  const [rowErrors, setRowErrors] = useState<{ name: boolean; headcount: boolean }[]>([])
  const [submitError, setSubmitError] = useState<string | null>(null)

  const pending = createActivity.isPending

  // 开始与结束都填齐时，实时校验先后顺序：结束必须晚于开始
  useEffect(() => {
    const startIso = composeDateTime(startDate, startHour, startMinute)
    const endIso = composeDateTime(endDate, endHour, endMinute)
    setEndsAtError(startIso !== null && endIso !== null && new Date(endIso) <= new Date(startIso))
  }, [startDate, startHour, startMinute, endDate, endHour, endMinute])

  const endComplete = composeDateTime(endDate, endHour, endMinute) !== null

  // 任何一项不合法都禁用「活动分工」，避免带着报错进入下一步
  const startIso = composeDateTime(startDate, startHour, startMinute)
  const hasStart = startIso !== null
  const startPast = startIso !== null && new Date(startIso).getTime() < Date.now()
  const hasEnd = endComplete
  const orderInvalid =
    hasStart &&
    hasEnd &&
    new Date(composeDateTime(endDate, endHour, endMinute) as string) <=
      new Date(composeDateTime(startDate, startHour, startMinute) as string)
  const rowsInvalid =
    deptRows.length === 0 ||
    deptRows.some((row) => row.name.trim() === '' || !(Number.parseInt(row.headcount, 10) > 0))
  const formInvalid =
    name.trim() === '' || !hasStart || !hasEnd || orderInvalid || startPast || rowsInvalid

  async function handleCreate(): Promise<void> {
    const nameInvalid = name.trim() === ''
    const startIso = composeDateTime(startDate, startHour, startMinute)
    const endIso = composeDateTime(endDate, endHour, endMinute)
    const startsAtInvalid = startIso === null
    const startPastInvalid = startIso !== null && new Date(startIso).getTime() < Date.now()
    const endsAtInvalid = endIso === null || (startIso !== null && new Date(endIso) <= new Date(startIso))
    const deptCountInvalid = deptRows.length === 0
    const nextRowErrors = deptRows.map((row) => ({
      name: row.name.trim() === '',
      headcount: !(Number.parseInt(row.headcount, 10) > 0),
    }))
    const rowsInvalid = nextRowErrors.some((item) => item.name || item.headcount)

    setNameError(nameInvalid)
    setStartsAtError(startsAtInvalid)
    setEndsAtError(endsAtInvalid)
    setDeptCountError(deptCountInvalid)
    setRowErrors(nextRowErrors)
    setSubmitError(startPastInvalid ? '开始时间不能早于现在' : null)

    if (nameInvalid || startsAtInvalid || endsAtInvalid || deptCountInvalid || rowsInvalid || startPastInvalid) return

    try {
      const created = await createActivity.mutateAsync({
        title: name.trim(),
        kind,
        departments: toDepartmentInput(deptRows),
        startsAt: startIso,
        endsAt: endIso,
        note: extra.trim() === '' ? null : extra.trim(),
      })
      saveOwnerToken(created.activity.id, created.ownerToken)
      saveNewDraft({
        name,
        kind,
        startDate,
        startHour,
        startMinute,
        endDate,
        endHour,
        endMinute,
        deptCount,
        deptRows,
        extra,
      })
      navigate(`/a/${created.activity.id}/ai`)
    } catch (error) {
      setSubmitError('数据异常，请稍后重试')
    }
  }

  return (
    <section className="screen" id="screen-new" aria-label="新建活动">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <div className="head-top">
              <Link to="/" className="icon-btn" aria-label="返回我的活动">
                <BackIcon />
              </Link>
            </div>
            <h1 className="h1">新建活动</h1>
          </header>
          <div className="rule" />

          <form
            className="form form-grid"
            noValidate
            onSubmit={(event) => event.preventDefault()}
          >
            <div className="field field-wide">
              <label className="label" htmlFor="newName">
                活动名称
              </label>
              <input
                id="newName"
                className="input"
                type="text"
                value={name}
                autoComplete="off"
                aria-invalid={nameError}
                aria-describedby={nameError ? 'nameError' : undefined}
                onChange={(event) => {
                  setName(event.target.value)
                  if (nameError) setNameError(false)
                }}
              />
              {nameError ? (
                <p className="field-error" id="nameError">
                  填一下活动名称
                </p>
              ) : null}
            </div>

            <div className="field field-wide">
              <span className="label" id="typeLabel">
                活动类型
              </span>
              <div className="chips" role="group" aria-labelledby="typeLabel">
                {TYPE_OPTIONS.map((option) => (
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={kind === option.value}
                    key={option.value}
                    onClick={() => setKind(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="newStartDate">
                开始时间
              </label>
              <div className="datetime-row">
                <input
                  id="newStartDate"
                  className="input"
                  type="date"
                  aria-label="开始日期"
                  value={startDate}
                  aria-invalid={startsAtError || startPast}
                  aria-describedby={startsAtError || startPast ? 'startsAtError' : undefined}
                  onChange={(event) => {
                    setStartDate(event.target.value)
                    if (startsAtError) setStartsAtError(false)
                    if (endsAtError) setEndsAtError(false)
                  }}
                />
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="23"
                  inputMode="numeric"
                 
                  aria-label="开始时"
                  value={startHour}
                  onChange={(event) => {
                    setStartHour(event.target.value)
                    if (startsAtError) setStartsAtError(false)
                    if (endsAtError) setEndsAtError(false)
                  }}
                />
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="59"
                  inputMode="numeric"
                 
                  aria-label="开始分"
                  value={startMinute}
                  onChange={(event) => {
                    setStartMinute(event.target.value)
                    if (startsAtError) setStartsAtError(false)
                    if (endsAtError) setEndsAtError(false)
                  }}
                />
              </div>
              {startsAtError ? (
                <p className="field-error" id="startsAtError">
                  补齐开始日期和时、分
                </p>
              ) : startPast ? (
                <p className="field-error" id="startsAtError">
                  开始时间不能早于现在
                </p>
              ) : null}
            </div>

            <div className="field">
              <label className="label" htmlFor="newEndDate">
                结束时间
              </label>
              <div className="datetime-row">
                <input
                  id="newEndDate"
                  className="input"
                  type="date"
                  aria-label="结束日期"
                  required
                  value={endDate}
                  aria-invalid={endsAtError}
                  aria-describedby={endsAtError ? 'endsAtError' : undefined}
                  onChange={(event) => {
                    setEndDate(event.target.value)
                    if (endsAtError) setEndsAtError(false)
                  }}
                />
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="23"
                  inputMode="numeric"
                 
                  aria-label="结束时"
                  value={endHour}
                  onChange={(event) => {
                    setEndHour(event.target.value)
                    if (endsAtError) setEndsAtError(false)
                  }}
                />
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="59"
                  inputMode="numeric"
                 
                  aria-label="结束分"
                  value={endMinute}
                  onChange={(event) => {
                    setEndMinute(event.target.value)
                    if (endsAtError) setEndsAtError(false)
                  }}
                />
              </div>
              {endsAtError ? (
                <p className="field-error" id="endsAtError">
                  {endComplete ? '结束时间要晚于开始时间' : '补齐结束时间'}
                </p>
              ) : null}
            </div>

            <div className="field">
              <label className="label" htmlFor="newDeptCount">
                参与部门数
              </label>
              <div className="input-wrap">
                <input
                  id="newDeptCount"
                  className="input"
                  type="number"
                  min="1"
                  max={MAX_DEPARTMENTS}
                  inputMode="numeric"
                  value={deptCount}
                  aria-invalid={deptCountError}
                  aria-describedby={deptCountError ? 'deptCountError' : undefined}
                  onChange={(event) => {
                    const raw = event.target.value
                    setDeptCount(raw)
                    if (deptCountError) setDeptCountError(false)
                    const parsed = Number.parseInt(raw, 10)
                    const size = Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, MAX_DEPARTMENTS) : 0
                    setDeptRows((current) => resizeDeptRows(current, size))
                    setRowErrors([])
                  }}
                />
                <span className="suffix">个</span>
              </div>
              {deptCountError ? (
                <p className="field-error" id="deptCountError">
                  填一下参与部门数
                </p>
              ) : null}
            </div>

            {deptRows.length > 0 ? (
              <div className="field field-wide">
                <span className="label">部门名称与人数</span>
                <div className="dept-edit-list">
                  {deptRows.map((row, index) => {
                    const rowError = rowErrors[index]
                    return (
                      <div className="dept-edit-item" key={index}>
                        <div className="dept-edit-row">
                          <input
                            className="input"
                            type="text"
                            autoComplete="off"
                           
                            aria-label={`第 ${index + 1} 个部门名称`}
                            aria-invalid={rowError ? rowError.name : false}
                            value={row.name}
                            onChange={(event) => {
                              const value = event.target.value
                              setRowErrors([])
                              setDeptRows((current) =>
                                current.map((item, itemIndex) =>
                                  itemIndex === index ? { ...item, name: value } : item,
                                ),
                              )
                            }}
                          />
                          <div className="input-wrap">
                            <input
                              className="input"
                              type="number"
                              min="1"
                              inputMode="numeric"
                             
                              aria-label={`第 ${index + 1} 个部门人数`}
                              aria-invalid={rowError ? rowError.headcount : false}
                              value={row.headcount}
                              onChange={(event) => {
                                const value = event.target.value
                                setRowErrors([])
                                setDeptRows((current) =>
                                  current.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, headcount: value } : item,
                                  ),
                                )
                              }}
                            />
                            <span className="suffix">人</span>
                          </div>
                        </div>
                        {rowError && rowError.name ? (
                          <p className="field-error">填一下部门名称</p>
                        ) : null}
                        {rowError && rowError.headcount ? (
                          <p className="field-error">填一下该部门人数</p>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : null}

            <div className="field field-wide">
              <label className="label" htmlFor="newExtra">
                特殊要求
              </label>
              <textarea
                id="newExtra"
                className="input textarea"
                rows={3}
               
                value={extra}
                onChange={(event) => setExtra(event.target.value)}
              />
            </div>
          </form>

          {submitError ? <p className="form-error">{submitError}</p> : null}
          {pending ? <p className="foot-note">正在创建…</p> : null}
        </div>
      </div>
      <footer className="action-bar">
        <div className="action-inner">
          {formInvalid && !pending ? (
            <p className="foot-note">还有必填项没填完，补齐后才能分工</p>
          ) : null}
          <button
            type="button"
            className="btn btn-primary od-fill"
            disabled={pending || formInvalid}
            onClick={() => void handleCreate()}
          >
            活动分工
          </button>
        </div>
      </footer>
    </section>
  )
}
