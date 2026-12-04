import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { readOwnerToken, useActivityBundle, useUpdateActivity } from '@/hooks/useDataSource'
import { useAuth } from '@/hooks/useAuth'
import { composeDateTime, splitDateTime } from '@/lib/format'
import type { ActivityBundle, ActivityKind } from '@/lib/dataTypes'

const TYPE_OPTIONS: { label: string; value: ActivityKind }[] = [
  { label: '晚会', value: 'gala' },
  { label: '比赛', value: 'contest' },
  { label: '讲座', value: 'lecture' },
  { label: '招新', value: 'recruit' },
  { label: '团建', value: 'practice' },
]

const MAX_DEPARTMENTS = 20

interface DeptRow {
  key: number
  id: string | null
  name: string
  headcount: string
}

let rowSeed = 0

function nextKey(): number {
  rowSeed += 1
  return rowSeed
}

function resizeRows(rows: DeptRow[], size: number): DeptRow[] {
  const next = rows.slice(0, size)
  while (next.length < size) {
    next.push({ key: nextKey(), id: null, name: '', headcount: '' })
  }
  return next
}

function BackIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

function EditForm({ bundle }: { bundle: ActivityBundle }) {
  const navigate = useNavigate()
  const updateActivity = useUpdateActivity()

  const start = splitDateTime(bundle.activity.startsAt)
  const end = splitDateTime(bundle.activity.endsAt)

  const [name, setName] = useState(bundle.activity.title)
  const [kind, setKind] = useState<ActivityKind>(bundle.activity.kind)
  const [startDate, setStartDate] = useState(start.date)
  const [startHour, setStartHour] = useState(start.hour)
  const [startMinute, setStartMinute] = useState(start.minute)
  const [endDate, setEndDate] = useState(end.date)
  const [endHour, setEndHour] = useState(end.hour)
  const [endMinute, setEndMinute] = useState(end.minute)
  const [extra, setExtra] = useState(bundle.activity.note ?? '')
  const [deptCount, setDeptCount] = useState(String(bundle.departments.length))
  const [deptRows, setDeptRows] = useState<DeptRow[]>(
    bundle.departments.map((department) => ({
      key: nextKey(),
      id: department.id,
      name: department.name,
      headcount: department.headcount === null || department.headcount === undefined ? '' : String(department.headcount),
    })),
  )
  const [nameError, setNameError] = useState(false)
  const [startsAtError, setStartsAtError] = useState(false)
  const [endsAtError, setEndsAtError] = useState(false)
  const [rowErrors, setRowErrors] = useState<{ name: boolean; headcount: boolean }[]>([])
  const [submitError, setSubmitError] = useState<string | null>(null)

  const pending = updateActivity.isPending

  // 开始与结束都填齐时，实时校验先后顺序：结束必须晚于开始
  useEffect(() => {
    const startIso = composeDateTime(startDate, startHour, startMinute)
    const endIso = composeDateTime(endDate, endHour, endMinute)
    setEndsAtError(startIso !== null && endIso !== null && new Date(endIso) <= new Date(startIso))
  }, [startDate, startHour, startMinute, endDate, endHour, endMinute])

  const hasStart = composeDateTime(startDate, startHour, startMinute) !== null
  const hasEnd = composeDateTime(endDate, endHour, endMinute) !== null
  const rowsInvalid =
    deptRows.length === 0 ||
    deptRows.some((row) => row.name.trim() === '' || !(Number.parseInt(row.headcount, 10) > 0))
  // 活动已经开始时允许保留过去的开始时间；尚未开始时不得改到过去
  const originalStartMs = bundle.activity.startsAt
    ? new Date(bundle.activity.startsAt).getTime()
    : null
  const startMs = composeDateTime(startDate, startHour, startMinute)
  const startPast =
    startMs !== null &&
    new Date(startMs).getTime() < Date.now() &&
    (originalStartMs === null || originalStartMs >= Date.now())
  const formInvalid = name.trim() === '' || !hasStart || !hasEnd || endsAtError || startPast || rowsInvalid

  async function handleSave(): Promise<void> {
    const startIso = composeDateTime(startDate, startHour, startMinute)
    const endIso = composeDateTime(endDate, endHour, endMinute)
    const nextRowErrors = deptRows.map((row) => ({
      name: row.name.trim() === '',
      headcount: !(Number.parseInt(row.headcount, 10) > 0),
    }))

    setNameError(name.trim() === '')
    setStartsAtError(startIso === null)
    setEndsAtError(
      endIso === null || (startIso !== null && new Date(endIso) <= new Date(startIso)),
    )
    setRowErrors(nextRowErrors)
    setSubmitError(null)

    const startMs = composeDateTime(startDate, startHour, startMinute)
    const originalStartMs = bundle.activity.startsAt
      ? new Date(bundle.activity.startsAt).getTime()
      : null
    const startPastInvalid =
      startMs !== null &&
      new Date(startMs).getTime() < Date.now() &&
      (originalStartMs === null || originalStartMs >= Date.now())

    if (startPastInvalid) {
      setSubmitError('开始时间不能早于现在')
      return
    }

    if (
      name.trim() === '' ||
      startIso === null ||
      endIso === null ||
      new Date(endIso) <= new Date(startIso) ||
      nextRowErrors.some((item) => item.name || item.headcount)
    ) {
      return
    }

    try {
      await updateActivity.mutateAsync({
        activityId: bundle.activity.id,
        title: name.trim(),
        kind,
        startsAt: startIso,
        endsAt: endIso,
        note: extra.trim() === '' ? null : extra.trim(),
        departments: deptRows.map((row) => ({
          id: row.id ?? undefined,
          name: row.name.trim(),
          headcount: Number.parseInt(row.headcount, 10),
        })),
      })
      navigate(`/a/${bundle.activity.id}/ai`, { state: { mode: 'edit' } })
    } catch (error) {
      setSubmitError('数据异常，请稍后重试')
    }
  }

  return (
    <>
      <form className="form form-grid" noValidate onSubmit={(event) => event.preventDefault()}>
        <div className="field field-wide">
          <label className="label" htmlFor="editName">
            活动名称
          </label>
          <input
            id="editName"
            className="input"
            type="text"
            value={name}
            autoComplete="off"
            aria-invalid={nameError}
            aria-describedby={nameError ? 'editNameError' : undefined}
            onChange={(event) => {
              setName(event.target.value)
              if (nameError) setNameError(false)
            }}
          />
          {nameError ? (
            <p className="field-error" id="editNameError">
              填一下活动名称
            </p>
          ) : null}
        </div>

        <div className="field field-wide">
          <span className="label" id="editTypeLabel">
            活动类型
          </span>
          <div className="chips" role="group" aria-labelledby="editTypeLabel">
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
          <label className="label" htmlFor="editStartDate">
            开始时间
          </label>
          <div className="datetime-row">
            <input
              id="editStartDate"
              className="input"
              type="date"
              aria-label="开始日期"
              value={startDate}
              aria-invalid={startsAtError || startPast}
              onChange={(event) => {
                setStartDate(event.target.value)
                if (startsAtError) setStartsAtError(false)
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
              }}
            />
          </div>
          {startsAtError ? (
            <p className="field-error">补齐开始日期和时、分</p>
          ) : startPast ? (
            <p className="field-error">开始时间不能早于现在</p>
          ) : null}
        </div>

        <div className="field">
          <label className="label" htmlFor="editEndDate">
            结束时间
          </label>
          <div className="datetime-row">
            <input
              id="editEndDate"
              className="input"
              type="date"
              aria-label="结束日期"
              required
              value={endDate}
              aria-invalid={endsAtError}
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
            <p className="field-error">
              {hasEnd ? '结束时间要晚于开始时间' : '补齐结束时间'}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="label" htmlFor="editDeptCount">
            参与部门数
          </label>
          <div className="input-wrap">
            <input
              id="editDeptCount"
              className="input"
              type="number"
              min="1"
              max={MAX_DEPARTMENTS}
              inputMode="numeric"
              value={deptCount}
              onChange={(event) => {
                const raw = event.target.value
                setDeptCount(raw)
                const parsed = Number.parseInt(raw, 10)
                const size =
                  Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, MAX_DEPARTMENTS) : 0
                setDeptRows((current) => resizeRows(current, size))
                setRowErrors([])
              }}
            />
            <span className="suffix">个</span>
          </div>
        </div>

        {deptRows.length > 0 ? (
          <div className="field field-wide">
            <span className="label">部门名称与人数</span>
            <div className="dept-edit-list">
              {deptRows.map((row, index) => {
                const rowError = rowErrors[index]
                return (
                  <div className="dept-edit-item" key={row.key}>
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
                            current.map((item) =>
                              item.key === row.key ? { ...item, name: value } : item,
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
                              current.map((item) =>
                                item.key === row.key ? { ...item, headcount: value } : item,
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
          <label className="label" htmlFor="editExtra">
            特殊要求
          </label>
          <textarea
            id="editExtra"
            className="input textarea"
            rows={3}
           
            value={extra}
            onChange={(event) => setExtra(event.target.value)}
          />
        </div>
      </form>

      {submitError ? <p className="form-error">{submitError}</p> : null}
      {pending ? <p className="foot-note">正在保存…</p> : null}
      {formInvalid && !pending ? (
        <p className="foot-note">还有必填项没填完，补齐后才能分工</p>
      ) : null}

      <div className="activity-edit-actions">
        <Link to={`/a/${bundle.activity.id}/info`} className="btn btn-ghost">
          取消
        </Link>
        <button
          type="button"
          className="btn btn-primary"
          disabled={pending || formInvalid}
          onClick={() => void handleSave()}
        >
          活动分工
        </button>
      </div>
    </>
  )
}

export default function EditActivity() {
  const { id } = useParams<{ id: string }>()
  const bundleQuery = useActivityBundle(id)
  const bundle = bundleQuery.data
  const { user } = useAuth()

  // 有创建者账号时只认账号；没有账号的历史活动才回退到本机 ownerToken
  const isOwner = Boolean(
    bundle &&
      (bundle.activity.ownerUserId != null
        ? user !== null && bundle.activity.ownerUserId === user.id
        : readOwnerToken(bundle.activity.id) === bundle.activity.ownerToken),
  )

  return (
    <section className="screen" id="screen-edit" aria-label="修改活动">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <div className="head-top">
              <Link to={`/a/${id ?? ''}/info`} className="icon-btn" aria-label="返回活动详情">
                <BackIcon />
              </Link>
            </div>
            <h1 className="h1">修改活动</h1>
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

          {bundle && !isOwner ? (
            <div className="empty">
              <p>只有总负责人可以修改活动</p>
              <Link to={`/a/${bundle.activity.id}/info`} className="btn btn-primary">
                查看活动
              </Link>
            </div>
          ) : null}

          {bundle && isOwner ? <EditForm bundle={bundle} /> : null}
        </div>
      </div>
    </section>
  )
}
