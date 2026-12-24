import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AttachmentList } from '@/components/TaskReviewSheet'
import {
  useAddMyTaskAttachment,
  useAddTaskAttachment,
  useMyTaskDetail,
  useRemoveMyTaskAttachment,
  useRemoveTaskAttachment,
  useSubmitField,
  useSubmitMyField,
  useTaskDetail,
  useUpdateMyTaskNote,
} from '@/hooks/useDataSource'
import { formatDue } from '@/lib/format'
import type { Submission, TaskField } from '@/lib/dataTypes'

const MAX_ATTACHMENT_BYTES = 1.5 * 1024 * 1024
const MAX_ATTACHMENTS = 3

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

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new Error('读取失败'))
    reader.readAsDataURL(file)
  })
}

export default function Join() {
  const { token, taskId } = useParams<{ token?: string; taskId?: string }>()
  const legacyQuery = useTaskDetail(token)
  const myQuery = useMyTaskDetail(taskId)
  const detailQuery = taskId !== undefined ? myQuery : legacyQuery
  const submitField = useSubmitField()
  const submitMyField = useSubmitMyField()
  const addAttachment = useAddTaskAttachment()
  const addMyAttachment = useAddMyTaskAttachment()
  const removeAttachment = useRemoveTaskAttachment()
  const removeMyAttachment = useRemoveMyTaskAttachment()
  const saveNote = useUpdateMyTaskNote()

  const [values, setValues] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [localSubmittedAt, setLocalSubmittedAt] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [noteDraft, setNoteDraft] = useState<string | null>(null)
  const [noteError, setNoteError] = useState<string | null>(null)
  const [noteSaved, setNoteSaved] = useState(false)

  useEffect(() => {
    setNoteDraft(null)
    setNoteSaved(false)
    setNoteError(null)
  }, [taskId])

  const detail = detailQuery.data
  const attachments = detail?.task.attachments ?? []
  const reviewed = detail?.task.status === 'done'
  const rejected = !reviewed && Boolean(detail?.task.reviewNote)
  const submissionByField = new Map<string, Submission>(
    detail ? detail.submissions.map((submission) => [submission.fieldId, submission]) : [],
  )
  const noteValue = noteDraft ?? detail?.task.submitNote ?? ''

  async function handleSaveNote(): Promise<void> {
    if (taskId === undefined) return
    setNoteSaved(false)
    setNoteError(null)
    try {
      const result = await saveNote.mutateAsync({ taskId, note: noteValue })
      setNoteDraft(result.submitNote ?? '')
      setNoteSaved(true)
    } catch {
      setNoteError('数据异常，请稍后重试')
    }
  }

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
        const valueText = field.type === 'file' ? null : value === '' ? null : value
        const fileUrl = field.type === 'file' ? (value === '' ? null : value) : null
        if (taskId !== undefined) {
          await submitMyField.mutateAsync({ taskId, fieldId: field.id, valueText, fileUrl })
        } else {
          await submitField.mutateAsync({
            taskToken: token ?? '',
            fieldId: field.id,
            valueText,
            fileUrl,
          })
        }
      }
      setEditing(false)
      setLocalSubmittedAt(new Date().toISOString())
    } catch (error) {
      setSubmitError('数据异常，请稍后重试')
    }
  }

  async function handleUpload(file: File): Promise<void> {
    setUploadError(null)
    if (attachments.length >= MAX_ATTACHMENTS) {
      setUploadError(`最多上传 ${MAX_ATTACHMENTS} 个文件`)
      return
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setUploadError('单个文件不要超过 1.5MB')
      return
    }

    setUploading(true)
    try {
      const dataUrl = await readAsDataUrl(file)
      const payload = {
        name: file.name,
        mime: file.type === '' ? 'application/octet-stream' : file.type,
        size: file.size,
        dataUrl,
      }
      if (taskId !== undefined) {
        await addMyAttachment.mutateAsync({ taskId, ...payload })
      } else {
        await addAttachment.mutateAsync({ taskToken: token ?? '', ...payload })
      }
    } catch {
      setUploadError('数据异常，请稍后重试')
    } finally {
      setUploading(false)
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
          <div className="head-top">
            <Link to="/" className="btn btn-ghost btn-compact">
              ← 返回我的活动
            </Link>
          </div>

          {detailQuery.isLoading ? (
            <div className="empty">
              <p>正在核对链接…</p>
            </div>
          ) : null}

          {detailQuery.isError ? (
            <div className="empty">
              <p>
                {taskId !== undefined
                  ? '这项分工不属于你，或已被删除'
                  : '这个链接已经失效，请联系活动负责人'}
              </p>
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
                {reviewed ? (
                  <div className="review-banner is-done">
                    已验收
                    {detail.task.reviewedAt ? ` · ${formatDue(detail.task.reviewedAt)}` : ''}
                  </div>
                ) : null}

                {rejected ? (
                  <div className="review-banner is-reject">
                    <strong>验收未通过</strong>
                    {detail.task.reviewedAt ? (
                      <span className="review-time tabular">{formatDue(detail.task.reviewedAt)}</span>
                    ) : null}
                    <p>{detail.task.reviewNote}</p>
                    <span className="review-hint">请修改后重新上传</span>
                  </div>
                ) : null}

                <section className="sheet-sec">
                  <h2 className="h2">提交材料</h2>
                  {attachments.length > 0 ? (
                    <AttachmentList
                      attachments={attachments}
                      onRemove={
                        reviewed
                          ? undefined
                          : (attachment) => {
                              const request =
                                taskId !== undefined
                                  ? removeMyAttachment.mutateAsync({
                                      taskId,
                                      attachmentId: attachment.id,
                                    })
                                  : removeAttachment.mutateAsync({
                                      taskToken: token ?? '',
                                      attachmentId: attachment.id,
                                    })
                              void request.catch(() => setUploadError('数据异常，请稍后重试'))
                            }
                      }
                    />
                  ) : (
                    <p className="group-empty">还没有上传材料</p>
                  )}

                  {!reviewed ? (
                    <div className="field">
                      <label className="label" htmlFor="task-upload">
                        上传图片或文件
                      </label>
                      <input
                        id="task-upload"
                        className="input"
                        type="file"
                        disabled={uploading || attachments.length >= MAX_ATTACHMENTS}
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          event.target.value = ''
                          if (file) void handleUpload(file)
                        }}
                      />
                      <p className="due-line">
                        {uploading
                          ? '正在上传…'
                          : `单个文件不超过 1.5MB，最多 ${MAX_ATTACHMENTS} 个`}
                      </p>
                      {uploadError ? <p className="field-error">{uploadError}</p> : null}
                    </div>
                  ) : null}
                </section>

                {taskId !== undefined && !reviewed ? (
                  <section className="sheet-sec">
                    <h2 className="h2">提交说明</h2>
                    <div className="field">
                      <label className="label" htmlFor="submit-note">
                        给负责人看的说明（可选）
                      </label>
                      <textarea
                        id="submit-note"
                        className="input textarea"
                        rows={3}
                        maxLength={500}
                        value={noteValue}
                        onChange={(event) => {
                          setNoteDraft(event.target.value)
                          setNoteSaved(false)
                        }}
                      />
                      <p className="due-line">
                        {noteSaved ? '已保存' : '简单说明交了什么、需要注意什么，负责人验收时会看到'}
                      </p>
                      {noteError ? <p className="field-error">{noteError}</p> : null}
                      <button
                        type="button"
                        className="btn btn-ghost btn-block"
                        disabled={saveNote.isPending}
                        onClick={() => void handleSaveNote()}
                      >
                        {saveNote.isPending ? '正在保存…' : '保存说明'}
                      </button>
                    </div>
                  </section>
                ) : null}

                {reviewed && detail.task.submitNote ? (
                  <section className="sheet-sec">
                    <h2 className="h2">提交说明</h2>
                    <p className="small soft">{detail.task.submitNote}</p>
                  </section>
                ) : null}

                {detail.fields.length > 0 ? <h2 className="h2">提交内容</h2> : null}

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
                      disabled={submitField.isPending || submitMyField.isPending}
                      onClick={() => void handleSubmit()}
                    >
                      {submitField.isPending || submitMyField.isPending ? '正在提交…' : '提交'}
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
