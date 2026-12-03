import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useImportActivity, useActivities, readOwnerToken } from '@/hooks/useDataSource'
import { decodeActivityShare, type SharedActivity } from '@/lib/share'

function BackIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

/** 从粘贴的分享链接里取出活动快照 */
function decodeShareLink(raw: string): SharedActivity | null {
  const text = raw.trim()
  if (text === '') return null
  const hashIndex = text.indexOf('#')
  const hash = hashIndex >= 0 ? text.slice(hashIndex + 1) : text
  const queryIndex = hash.indexOf('?')
  if (queryIndex < 0) return null
  const payload = new URLSearchParams(hash.slice(queryIndex + 1)).get('d')
  return payload ? decodeActivityShare(payload) : null
}

export default function JoinActivity() {
  const navigate = useNavigate()
  const importActivity = useImportActivity()
  const activitiesQuery = useActivities()
  const [link, setLink] = useState('')
  const [error, setError] = useState<string | null>(null)

  const preview = decodeShareLink(link)
  const activities = activitiesQuery.data ?? []
  // 自己创建的活动不能再次加入
  const ownActivity = preview
    ? activities.find(
        (activity) =>
          readOwnerToken(activity.id) !== '' &&
          (preview.activityId !== undefined
            ? activity.id === preview.activityId
            : activity.title === preview.title &&
              activity.startsAt === preview.startsAt &&
              activity.endsAt === preview.endsAt),
      )
    : undefined

  async function handleJoin(): Promise<void> {
    if (ownActivity) return
    const shared = decodeShareLink(link)
    if (!shared) {
      setError('链接无效，请粘贴完整的活动分享链接')
      return
    }
    setError(null)
    try {
      const result = await importActivity.mutateAsync({
        sourceActivityId: shared.activityId,
        title: shared.title,
        kind: shared.kind,
        startsAt: shared.startsAt,
        endsAt: shared.endsAt,
        note: shared.note,
        departments: shared.departments,
        tasks: shared.tasks,
      })
      navigate(`/a/${result.activityId}/info`)
    } catch (error) {
      setError('数据异常，请稍后重试')
    }
  }

  return (
    <section className="screen" id="screen-join" aria-label="加入活动">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <div className="head-top">
              <Link to="/" className="icon-btn" aria-label="返回我的活动">
                <BackIcon />
              </Link>
            </div>
            <h1 className="h1">加入活动</h1>
          </header>
          <div className="rule" />

          <form className="form" noValidate onSubmit={(event) => event.preventDefault()}>
            <div className="field">
              <label className="label" htmlFor="joinLink">
                活动链接
              </label>
              <input
                id="joinLink"
                className="input"
                type="text"
                autoComplete="off"
               
                value={link}
                aria-invalid={error !== null}
                aria-describedby={error ? 'joinLinkError' : undefined}
                onChange={(event) => {
                  setLink(event.target.value)
                  if (error) setError(null)
                }}
              />
              {error ? (
                <p className="field-error" id="joinLinkError">
                  {error}
                </p>
              ) : null}
              {ownActivity ? (
                <p className="foot-note">这是你自己创建的活动，无需加入</p>
              ) : preview ? (
                <p className="foot-note">将加入：{preview.title}</p>
              ) : null}
            </div>
          </form>
        </div>
      </div>

      <footer className="action-bar">
        <div className="action-inner">
          {ownActivity ? (
            <Link to={`/a/${ownActivity.id}/info`} className="btn btn-primary od-fill">
              查看活动
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-primary od-fill"
              disabled={importActivity.isPending}
              onClick={() => void handleJoin()}
            >
              {importActivity.isPending ? '正在加入…' : '确认加入'}
            </button>
          )}
        </div>
      </footer>
    </section>
  )
}
