import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { AppUser } from '@/lib/dataTypes'
import { clearSessionToken, readSessionToken, writeSessionToken } from '@/lib/session'
import { useDataSource } from './useDataSource'

interface AuthValue {
  user: AppUser | null
  loading: boolean
  login(name: string, studentId: string): Promise<void>
  register(name: string, studentId: string): Promise<void>
  logout(): void
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const source = useDataSource()
  const queryClient = useQueryClient()
  const [user, setUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = readSessionToken()
    if (token === '') {
      setLoading(false)
      return
    }
    let cancelled = false
    source
      .me(token)
      .then((next) => {
        if (!cancelled) setUser(next)
      })
      .catch(() => {
        clearSessionToken()
        if (!cancelled) setUser(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [source])

  const login = useCallback(
    async (name: string, studentId: string) => {
      const result = await source.login(name, studentId)
      writeSessionToken(result.token)
      queryClient.clear()
      setUser(result.user)
    },
    [queryClient, source],
  )

  const register = useCallback(
    async (name: string, studentId: string) => {
      const result = await source.register(name, studentId)
      writeSessionToken(result.token)
      queryClient.clear()
      setUser(result.user)
    },
    [queryClient, source],
  )

  const logout = useCallback(() => {
    const token = readSessionToken()
    clearSessionToken()
    queryClient.clear()
    setUser(null)
    if (token !== '') void source.logout(token).catch(() => undefined)
  }, [queryClient, source])

  // 后端判定会话失效时，直接回到登录页，避免页面一直显示“数据异常”
  useEffect(() => {
    function handleUnauthorized(): void {
      clearSessionToken()
      queryClient.clear()
      setUser(null)
    }
    window.addEventListener('paihuo:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('paihuo:unauthorized', handleUnauthorized)
  }, [queryClient])

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (value === null) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return value
}
