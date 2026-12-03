import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useSubmitField, useTaskDetail } from '@/hooks/useDataSource'
import { formatDue } from '@/lib/format'
import type { Submission, TaskField } from '@/lib/dataTypes'

function isSubmitted(submission: Submission | undefined): boolean {
  return submission !== undefined && (submission.status === 'submitted' || submission.status === 'approved')
}

function latestSubmittedAt(submissions: Submission[]): string | null {
  const times = submissions
    .map((submission) => new Date(submission.submittedAt).getTime())
    .filter((time) => !Number.isNaN(time))
  if (times.length === 0) return null
  return new Date(Math.max(...times)).toISOString()
}

export default function Join() {
  const { token } = useParams<{ token: string }>()
  const detailQuery = useTaskDetail(token)
  const submitField = useSubmitField()

  const [values, setValues] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [localSubmittedAt, setLocalSubmittedAt] = useState<string | null>(null)

  const detail = detailQuery.data
  const submissionByField = new Map<string, Submission>(
    detail ? detail.submissions.map((submission) => [submission.fieldId, submission]) : [],
  )

  function valueFor(field: TaskField): string {
    if (values[field.id] !== undefined) return values[field.id]
    const submission = submissionByField.get(field.id)
    if (!submission) return ''
    return submission.valueText ?? submission.fileUrl ?? ''
  }

  function updateValue(fieldId: string, value: string): void {
    setValues((current) => ({ ...current, [fieldId]: value }))
    setErrors((current) => {
      if (current[fieldId] === undefined) return current
      const next = { ...current }
      delete next[fieldId]
      return next
    })
  }

  async function handleSubmit(): Promise<void> {
    if (!detail) return

    const nextErrors: Record<string, string> = {}
    for (const field of detail.fields) {
      if (field.required && valueFor(field).trim() === '') {
        nextErrors[field.id] = '这项还没填'
      }
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitError(null)
    try {
      for (const field of detail.fields) {
        const value = valueFor(field).trim()
        await submitField.mutateAsync({
          taskToken: token ?? '',
          fieldId: field.id,
          valueText: field.type === 'file' ? null : value === '' ? null : value,
          fileUrl: field.type === 'file' ? (value === '' ? null : value) : null,
        })
      }
      setEditing(false)
      setLocalSubmittedAt(new Date().toISOString())
    } catch (error) {
      setSubmitError('数据异常，请稍后重试')
    }
  }

  const allSubmitted =
    detail !== undefined &&
    detail.fields.length > 0 &&
    detail.fields.every((field) => isSubmitted(submissionByField.get(field.id)))
  const committed = detail !== undefined && !editing && (allSubmitted || localSubmittedAt !== null)
  const committedAt = localSubmittedAt ?? (detail ? latestSubmittedAt(detail.submissions) : null)

  return (
    <section className="screen" id="screen-submit" aria-label="任务提交">
      <div className="scr-body">
        <div className="page-col">
          {detailQuery.isLoading ? (
            <div className="empty">
              <p>正在核对链接…</p>
            </div>
          ) : null}

          {detailQuery.isError ? (
            <div className="empty">
              <p>这个链接已经失效，请联系活动负责人</p>
            </div>
          ) : null}

          {detail ? (
            <div className="submit-layout">
              <aside className="submit-aside">
                <header className="scr-head">
                  <h2 className="h2">你要交：{detail.task.title}</h2>
                </header>
                <div className="rule" />
              </aside>

              <div className="submit-main">
                {detail.fields.length === 0 ? (
                  <div className="empty">
                    <p>这项不用交东西</p>
                  </div>
                ) : null}

                {detail.fields.length > 0 && committed ? (
                  <div className="committed">
                    <div className="commit-head">
                      <h2 className="h2">{detail.task.title}</h2>
                      {committedAt ? (
                        <p className="commit-time tabular">已于 {formatDue(committedAt)} 提交</p>
                      ) : null}
                    </div>
                    {detail.fields.map((field) => {
                      const value = valueFor(field)
                      return (
                        <div className="readout" key={field.id}>
                          <span className="small muted">{field.label}</span>
                          <span className="readout-val">{value === '' ? '已提交' : value}</span>
                        </div>
                      )
                    })}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        setEditing(true)
                        setLocalSubmittedAt(null)
                        setSubmitError(null)
                      }}
                    >
                      修改
                    </button>
                  </div>
                ) : null}

                {detail.fields.length > 0 && !committed ? (
                  <form className="form" noValidate onSubmit={(event) => event.preventDefault()}>
                    {detail.fields.map((field) => (
                      <div className="field" key={field.id}>
                        <label className="label" htmlFor={`submit-${field.id}`}>
                          {field.label}
                          {field.required ? <span className="req"> *</span> : null}
                        </label>

                        {field.type === 'longtext' ? (
                          <textarea
                            id={`submit-${field.id}`}
                            className="input textarea"
                            rows={4}
                            value={valueFor(field)}
                            aria-invalid={errors[field.id] !== undefined}
                            onChange={(event) => updateValue(field.id, event.target.value)}
                          />
                        ) : null}

                        {field.type === 'file' ? (
                          <>
                            <input
                              id={`submit-${field.id}`}
                              className="input"
                              type="file"
                              aria-invalid={errors[field.id] !== undefined}
                              onChange={(event) => {
                                const file = event.target.files?.[0]
                                if (!file) return
                                if (file.size > 10 * 1024 * 1024) {
                                  setErrors((current) => ({ ...current, [field.id]: '文件超过 10MB' }))
                                  return
                                }
                                updateValue(field.id, file.name)
                              }}
                            />
                            {valueFor(field) !== '' ? (
                              <p className="due-line">当前文件：{valueFor(field)}</p>
                            ) : null}
                          </>
                        ) : null}

                        {field.type === 'text' ? (
                          <input
                            id={`submit-${field.id}`}
                            className="input"
                            type="text"
                            value={valueFor(field)}
                            aria-invalid={errors[field.id] !== undefined}
                            onChange={(event) => updateValue(field.id, event.target.value)}
                          />
                        ) : null}

                        {field.type === 'link' ? (
                          <input
                            id={`submit-${field.id}`}
                            className="input"
                            type="url"
                           
                            value={valueFor(field)}
                            aria-invalid={errors[field.id] !== undefined}
                            onChange={(event) => updateValue(field.id, event.target.value)}
                          />
                        ) : null}

                        {errors[field.id] ? <p className="field-error">{errors[field.id]}</p> : null}
                      </div>
                    ))}

                    {submitError ? <p className="form-error">{submitError}</p> : null}

                    <button
                      type="button"
                      className="btn btn-primary btn-block"
                      disabled={submitField.isPending}
                      onClick={() => void handleSubmit()}
                    >
                      {submitField.isPending ? '正在提交…' : '提交'}
                    </button>
                  </form>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}
