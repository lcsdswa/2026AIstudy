const OWNER_KEY = 'paihuo:owner_token'
const TASK_KEY = 'paihuo:task_token'

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    // localStorage 被禁用时不影响主流程
    return null
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) {
      window.localStorage.removeItem(key)
    } else {
      window.localStorage.setItem(key, value)
    }
  } catch {
    // 静默失败：写入失败时调用方仍可继续使用内存态
  }
}

export const ownerToken = {
  get: () => read(OWNER_KEY),
  set: (value: string) => write(OWNER_KEY, value),
  clear: () => write(OWNER_KEY, null),
}

export const taskToken = {
  get: () => read(TASK_KEY),
  set: (value: string) => write(TASK_KEY, value),
  clear: () => write(TASK_KEY, null),
}
