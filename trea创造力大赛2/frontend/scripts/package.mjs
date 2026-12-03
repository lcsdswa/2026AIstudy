// 构建后把单文件产物写回 frontend/index.html —— 它是唯一前端载体，双击即可打开
import { copyFileSync, existsSync, statSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const built = resolve(rootDir, 'dist/app/index.html')
const target = resolve(rootDir, 'index.html')

if (!existsSync(built)) {
  console.error(`[package] 找不到构建产物：${built}`)
  process.exit(1)
}

mkdirSync(dirname(target), { recursive: true })
copyFileSync(built, target)

const kb = (statSync(target).size / 1024).toFixed(1)
console.log(`[package] 已写入 index.html（单文件，${kb} KB）`)
