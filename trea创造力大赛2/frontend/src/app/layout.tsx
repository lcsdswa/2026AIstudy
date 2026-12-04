import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import Login from '@/pages/Login'

export default function Layout() {
  const { user, loading } = useAuth()
  const location = useLocation()
  // 活动链接是只读快照，未登录的人也能查看
  const isPublicShare = location.pathname === '/share'

  return (
    <div className="app-host">
      <div className="app">
        {isPublicShare ? (
          <Outlet />
        ) : loading ? (
          <section className="screen" aria-label="正在登录">
            <div className="empty">
              <p>正在登录…</p>
            </div>
          </section>
        ) : user === null ? (
          <Login />
        ) : (
          <Outlet />
        )}
      </div>
    </div>
  )
}
