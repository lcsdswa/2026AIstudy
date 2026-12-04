import { createHashRouter, Navigate } from 'react-router-dom'
import Layout from './layout'
import AiConfirm from '@/pages/AiConfirm'
import ActivityDetail from '@/pages/ActivityDetail'
import Archive from '@/pages/Archive'
import EditActivity from '@/pages/EditActivity'
import Home from '@/pages/Home'
import Join from '@/pages/Join'
import JoinActivity from '@/pages/JoinActivity'
import NewActivity from '@/pages/NewActivity'
import SharedActivity from '@/pages/SharedActivity'

// 10 条路由，与 04-UI设计文档.md 第 4 节页面清单逐条对应（旧 /a/:id 看板重定向到详情，/share 为参与者只读链接）
// 用 hash 路由：既可部署到静态托管，也能直接双击 dist/index.html 打开（file:// 下 history 路由不可用）
export const router = createHashRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/new', element: <NewActivity /> },
      { path: '/join', element: <JoinActivity /> },
      { path: '/a/:id', element: <Navigate to="info" replace /> },
      { path: '/a/:id/info', element: <ActivityDetail /> },
      { path: '/a/:id/edit', element: <EditActivity /> },
      { path: '/a/:id/ai', element: <AiConfirm /> },
      { path: '/t/:token', element: <Join /> },
      { path: '/task/:taskId', element: <Join /> },
      { path: '/share', element: <SharedActivity /> },
      { path: '/a/:id/archive', element: <Archive /> },
    ],
  },
])
