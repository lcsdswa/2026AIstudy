import { Link } from 'react-router-dom'
import { ActivityStatusLine, NudgeSlip, TaskGroups } from '@/components/ActivityView'
import { useActivityBundle } from '@/hooks/useDataSource'
import { summarizeTasks } from '@/lib/dataTypes'
import { seedDemoData } from '@/lib/localDataSource'

function BackIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

export default function Demo() {
  const bundleQuery = useActivityBundle('a1')
  const bundle = bundleQuery.data
  const stats = bundle ? summarizeTasks(bundle.tasks) : null

  return (
    <section className="screen" id="screen-demo" aria-label="演示活动">
      <div className="scr-body">
        <div className="banner" role="status">
          <span className="od-fill">这是演示活动，你可以随便点</span>
        </div>

        {bundleQuery.isLoading ? (
          <div className="empty">
            <p>正在读取演示数据…</p>
          </div>
        ) : null}

        {bundleQuery.isError ? (
          <div className="empty">
            <p>读不到数据，稍后重试</p>
            <button type="button" className="btn btn-primary" onClick={() => void bundleQuery.refetch()}>
              重试
            </button>
          </div>
        ) : null}

        {bundle && bundle.tasks.length === 0 ? (
          <div className="empty">
            <p>演示数据还没载入</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                seedDemoData()
                void bundleQuery.refetch()
              }}
            >
              载入演示数据
            </button>
          </div>
        ) : null}

        {bundle && bundle.tasks.length > 0 ? (
          <div className="board-layout">
            <aside className="board-side">
              <header className="scr-head">
                <div className="head-top">
                  <Link to="/" className="icon-btn" aria-label="返回我的活动">
                    <BackIcon />
                  </Link>
                  <span className="crumb">演示</span>
                </div>
                <h1 className="display">{bundle.activity.title}</h1>
                <ActivityStatusLine bundle={bundle} />
              </header>
            </aside>
            <div className="board-main">
              <TaskGroups bundle={bundle} />
            </div>
          </div>
        ) : null}
      </div>

      {bundle && stats ? (
        <NudgeSlip activityId={bundle.activity.id} unassigned={stats.unassigned} />
      ) : null}
    </section>
  )
}
