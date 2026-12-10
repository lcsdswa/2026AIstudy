import { createRoot } from 'react-dom/client'//引入createRoot函数，用于创建一个React根元素。
import App from './App2'//引入根组件 App。




createRoot(document.getElementById('root')).render(//将App组件渲染到页面上。
  <App></App>
)
