import { Outlet } from 'react-router-dom'

export default function Layout() {
  return (
    <div className="app-host">
      <div className="app">
        <Outlet />
      </div>
    </div>
  )
}
