import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { isSupabaseEnabled } from '@/lib/supabaseDataSource'

export default function Login() {
  const { login, register } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [studentId, setStudentId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [backendState, setBackendState] = useState<'checking' | 'ok' | 'down'>(
    isSupabaseEnabled ? 'checking' : 'down',
  )

  useEffect(() => {
    if (!isSupabaseEnabled) return
    let cancelled = false
    fetch('/health')
      .then((response) => {
        if (!cancelled) setBackendState(response.ok ? 'ok' : 'down')
      })
      .catch(() => {
        if (!cancelled) setBackendState('down')
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSubmit(): Promise<void> {
    const trimmedName = name.trim()
    const trimmedId = studentId.trim()
    if (trimmedName === '' || trimmedId === '') {
      setError('请填写姓名和学号')
      return
    }

    setPending(true)
    setError(null)
    try {
      if (mode === 'register') {
        await register(trimmedName, trimmedId)
      } else {
        await login(trimmedName, trimmedId)
      }
    } catch (nextError) {
      const fallback = mode === 'register' ? '注册失败，请稍后重试' : '登录失败，请稍后重试'
      setError(nextError instanceof Error ? nextError.message : fallback)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="screen" id="screen-login" aria-label="登录">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <span className="crumb">放心派</span>
            <h1 className="display">{mode === 'register' ? '注册' : '登录'}</h1>
          </header>
          <div className="rule" />
          <p className="small muted">
            {mode === 'register'
              ? '注册会把姓名和学号写入名单，成功后自动登录。'
              : '请使用数据库名单中的姓名和学号登录。'}
          </p>

          {backendState === 'down' ? (
            <p className="form-error">
              {isSupabaseEnabled
                ? `连不上后端服务。请先运行 node backend/server.mjs，再打开 http://localhost:8787（当前地址：${window.location.origin}）`
                : `当前是本地演示模式（${window.location.origin}），这里的名单不是后端名单。请改用 http://localhost:8787 打开`}
            </p>
          ) : null}

          <form
            className="form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              void handleSubmit()
            }}
          >
            <div className="field">
              <label className="label" htmlFor="login-name">
                姓名
              </label>
              <input
                id="login-name"
                className="input"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="login-student-id">
                学号
              </label>
              <input
                id="login-student-id"
                className="input"
                type="text"
                inputMode="numeric"
                autoComplete="username"
                value={studentId}
                onChange={(event) => setStudentId(event.target.value)}
              />
            </div>

            {error !== null ? <p className="form-error">{error}</p> : null}

            <button type="submit" className="btn btn-primary btn-block" disabled={pending}>
              {pending ? (mode === 'register' ? '正在注册…' : '正在登录…') : mode === 'register' ? '注册并登录' : '登录'}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-block"
              disabled={pending}
              onClick={() => {
                setError(null)
                setMode(mode === 'register' ? 'login' : 'register')
              }}
            >
              {mode === 'register' ? '返回登录' : '注册新账号'}
            </button>
          </form>

          {!isSupabaseEnabled ? (
            <p className="due-line">
              本地演示账号：演示负责人 / 1001，演示参与者 / 1002
            </p>
          ) : null}
        </div>
      </div>
    </section>
  )
}
