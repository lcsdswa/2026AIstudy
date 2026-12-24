import { useState } from 'react'
import { formatDue } from '@/lib/format'
import type { TaskAttachment, TaskWithProgress } from '@/lib/dataTypes'
import { useAcceptTask, useRejectTask } from '@/hooks/useDataSource'

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function CloseIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export function AttachmentList({
  attachments,
  onRemove,
}: {
  attachments: TaskAttachment[]
  onRemove?: (attachment: TaskAttachment) => void
}) {
  return (
    <ul className="attach-list">
      {attachments.map((attachment) => {
        const isImage = attachment.mime.startsWith('image/')
        return (
          <li className="attach-item" key={attachment.id}>
            {isImage ? (
              <a
                className="attach-thumb"
                href={attachment.dataUrl}
                target="_blank"
                rel="noreferrer"
                aria-label={`查看 ${attachment.name}`}
              >
                <img src={attachment.dataUrl} alt={attachment.name} />
              </a>
            ) : (
              <span className="attach-file" aria-hidden="true">FILE</span>
            )}
            <div className="attach-main">
              <a className="attach-name" href={attachment.dataUrl} download={attachment.name}>
                {attachment.name}
              </a>
              <span className="attach-meta tabular">
                {formatSize(attachment.size)} · {formatDue(attachment.uploadedAt)}
              </span>
            </div>
            {onRemove ? (
              <button type="button" className="attach-open" onClick={() => onRemove(attachment)}>
                移除
              </button>
            ) : (
              <a className="attach-open" href={attachment.dataUrl} download={attachment.name}>
                下载
              </a>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function TaskReviewSheet({
  task,
  activityId,
  canReview,
  onClose,
  onToast,
}: {
  task: TaskWithProgress
  activityId: string
  canReview: boolean
  onClose: () => void
  onToast: (text: string) => void
}) {
  const acceptTask = useAcceptTask()
  const rejectTask = useRejectTask()

  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)

  const attachments = task.attachments ?? []
  const accepted = task.status === 'done'
  const rejected = !accepted && Boolean(task.reviewNote)
  const pending = !accepted && !rejected && attachments.length > 0
  const canOperate = canReview && !accepted

  async function handleAccept(): Promise<void> {
    setWorking(true)
    try {
      await acceptTask.mutateAsync({ taskId: task.id, activityId })
      onToast('已验收')
      onClose()
    } catch {
      onToast('数据异常，请稍后重试')
    } finally {
      setWorking(false)
    }
  }

  async function handleReject(): Promise<void> {
    const reason = note.trim()
    if (reason === '') {
      setNoteError('请填写不通过的原因')
      return
    }
    setNoteError(null)
    setWorking(true)
    try {
      await rejectTask.mutateAsync({ taskId: task.id, activityId, note: reason })
      onToast('已退回，负责人会看到原因')
      onClose()
    } catch {
      onToast('数据异常，请稍后重试')
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="layer" role="dialog" aria-modal="true" aria-label={`审核 ${task.title}`}>
      <button type="button" className="layer-veil" aria-label="关闭" onClick={onClose} />
      <div className="sheet">
        <header className="sheet-head">
          <div className="sheet-title">
            <span className="crumb">{task.assigneeName ?? '还没人接'}</span>
            <h2 className="h2">{task.title}</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="关闭" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>

        <div className="sheet-body">
          {accepted ? (
            <div className="review-banner is-done">
              已验收{task.reviewedAt ? ` · ${formatDue(task.reviewedAt)}` : ''}
            </div>
          ) : null}

          {rejected ? (
            <div className="review-banner is-reject">
              <strong>已退回</strong>
              {task.reviewedAt ? <span className="review-time tabular">{formatDue(task.reviewedAt)}</span> : null}
              <p>{task.reviewNote}</p>
            </div>
          ) : null}

          {pending ? <div className="review-banner is-pending">有材料待验收</div> : null}

          <section className="sheet-sec">
            <h3 className="h3">提交的材料</h3>
            {attachments.length === 0 ? (
              <p className="group-empty">还没有上传材料</p>
            ) : (
              <AttachmentList attachments={attachments} />
            )}
          </section>

          {task.submitNote ? (
            <section className="sheet-sec">
              <h3 className="h3">提交说明</h3>
              <p className="small soft">{task.submitNote}</p>
            </section>
          ) : null}

          {canOperate ? (
            <section className="sheet-sec">
              <label className="label" htmlFor="review-note">
                不通过的原因
              </label>
              <textarea
                id="review-note"
                className="input textarea"
                rows={3}
                value={note}
                aria-invalid={noteError !== null}
                placeholder=""
                onChange={(event) => {
                  setNote(event.target.value)
                  if (noteError !== null) setNoteError(null)
                }}
              />
              {noteError ? <p className="field-error">{noteError}</p> : null}
              <div className="sheet-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={working}
                  onClick={() => void handleReject()}
                >
                  不通过
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={working}
                  onClick={() => void handleAccept()}
                >
                  验收通过
                </button>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  )
}
