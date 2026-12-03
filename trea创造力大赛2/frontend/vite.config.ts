import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * 开发期把 / 指向真正的源码入口 app/index.html：
 * frontend/index.html 是构建产物（单文件载体），直接访问会看到旧版本。
 */
function devEntryRedirect(): Plugin {
  return {
    name: 'dev-entry-redirect',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/' || req.url === '/index.html') {
          res.writeHead(302, { Location: '/app/index.html' })
          res.end()
          return
        }
        next()
      })
    },
  }
}

export default defineConfig({
  // 相对路径 + 单文件内联：构建产物可直接双击打开
  base: './',
  plugins: [react(), viteSingleFile(), devEntryRedirect()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // 源码入口在 app/index.html；构建后由 scripts/package.mjs 复制为 frontend/index.html
    rollupOptions: {
      input: fileURLToPath(new URL('./app/index.html', import.meta.url)),
    },
    // 微信内置浏览器白屏容错：构建目标降至 ES2018
    target: 'es2018',
    sourcemap: false,
    assetsInlineLimit: 1024 * 1024,
    cssCodeSplit: false,
  },
})
