import { readdirSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** 清理 Vite 加载 vite.config.ts 时产生的临时文件（异常退出时会残留） */
const here = path.dirname(fileURLToPath(import.meta.url))
const targetDirs = [path.resolve(here, '..'), path.resolve(here, '..', '..')]
const pattern = /^vite\.config\.ts\.timestamp-.*\.mjs$/

for (const dir of targetDirs) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    continue
  }
  for (const name of entries) {
    if (!pattern.test(name)) continue
    const file = path.join(dir, name)
    try {
      unlinkSync(file)
      console.log(`已删除临时文件 ${file}`)
    } catch {
      // 文件可能已被 Vite 自己清理
    }
  }
}
