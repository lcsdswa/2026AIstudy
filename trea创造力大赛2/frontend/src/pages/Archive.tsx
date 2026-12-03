import { Link, useParams } from 'react-router-dom'
import { ActivityStatusLine, TaskGroups } from '@/components/ActivityView'
import { useActivityBundle } from '@/hooks/useDataSource'

function BackIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

export default function Archive() {
  const { id } = useParams<{ id: string }>()
  const bundleQuery = useActivityBundle(id)
  const bundle = bundleQuery.data

  return (
    <section className="screen" id="screen-archive" aria-label="归档">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <div className="head-top">
              <Link to="/" className="icon-btn" aria-label="返回我的活动">
                <BackIcon />
              </Link>
            </div>
            <h1 className="display">{bundle ? bundle.activity.title : '归档'}</h1>
          </header>
          <div className="rule" />

          {bundleQuery.isLoading ? (
            <div className="empty">
              <p>正在读取归档…</p>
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

          {bundle && bundle.tasks.length === 0 ? (
            <div className="empty">
              <p>还没有任务</p>
              <Link to="/" className="btn btn-primary">
                返回活动列表
              </Link>
            </div>
          ) : null}

          {bundle && bundle.tasks.length > 0 ? (
            <>
              <ActivityStatusLine bundle={bundle} />
              <TaskGroups bundle={bundle} />
            </>
          ) : null}

          <div className="archive-actions">
            <button type="button" className="btn btn-primary" disabled>
              重新打开
            </button>
            <Link to="/" className="btn btn-ghost">
              返回活动列表
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
