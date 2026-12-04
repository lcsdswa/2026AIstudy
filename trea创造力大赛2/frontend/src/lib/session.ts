const SESSION_KEY = 'paihuo:session'

/**
 * 登录态只保存在当前标签页：
 * - 新开标签页、重新打开浏览器都需要重新登录；
 * - 当前页面刷新仍保持登录，避免误触刷新就要重填。
 */
let legacyCleared = false

function clearLegacyPersistentSession(): void {
  if (legacyCleared) return
  legacyCleared = true
  try {
    // 旧版本把登录态存在 localStorage，升级后先清掉，确保默认回到登录页
    window.localStorage.removeItem(SESSION_KEY)
  } catch {
    // 忽略
  }
}

export function readSessionToken(): string {
  clearLegacyPersistentSession()
  try {
    return window.sessionStorage.getItem(SESSION_KEY) ?? ''
  } catch {
    return ''
  }
}

export function writeSessionToken(token: string): void {
  clearLegacyPersistentSession()
  try {
    window.sessionStorage.setItem(SESSION_KEY, token)
  } catch {
    // 存储不可用时仅当前页面可用
  }
}

export function clearSessionToken(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // 忽略
  }
  try {
    window.localStorage.removeItem(SESSION_KEY)
  } catch {
    // 忽略
  }
}
