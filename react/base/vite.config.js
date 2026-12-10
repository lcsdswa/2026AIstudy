import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,      //固定开发服务器端口
    strictPort: true,//端口被占用时直接报错，而不是自动切换到其他端口
  },
})
