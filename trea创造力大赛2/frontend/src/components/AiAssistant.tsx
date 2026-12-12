import { useEffect, useRef, useState } from 'react'
import { useAiChat } from '@/hooks/useDataSource'
import type { AiChatMessage } from '@/lib/dataTypes'

const GREETING =
  '我是 AI 小助手，可以读取你分配到的任务，帮你分析下一步、整理需要提交的材料。'

const QUICK_PROMPTS = ['分析我的任务', '我还需要提交什么', '退回原因怎么处理']

function CloseIcon() {
  return (
    <svg
      className="od-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export function AiAssistant() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<AiChatMessage[]>([
    { role: 'assistant', content: GREETING },
  ])
  const [input, setInput] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const chat = useAiChat()
  const bodyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const element = bodyRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [open, messages, chat.isPending])

  async function send(text: string): Promise<void> {
    const trimmed = text.trim()
    if (trimmed === '' || chat.isPending) return

    const history = messages.slice(-10)
    setMessages((previous) => [...previous, { role: 'user', content: trimmed }])
    setInput('')
    setNotice(null)

    try {
      const result = await chat.mutateAsync({ message: trimmed, history })
      setMessages((previous) => [...previous, { role: 'assistant', content: result.reply }])
      if (result.fallback) {
        setNotice(
          result.configured
            ? '模型服务暂时不可用，当前显示本地任务分析。'
            : '未配置模型 API，当前显示本地任务分析。',
        )
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : '请稍后重试'
      setMessages((previous) => [
        ...previous,
        { role: 'assistant', content: `暂时无法回答：${reason}` },
      ])
    }
  }

  return (
    <>
      <button
        type="button"
        className="ai-fab"
        aria-label="打开 AI 小助手"
        onClick={() => setOpen(true)}
      >
        <span className="ai-fab-mark" aria-hidden="true">
          AI
        </span>
        <span>小助手</span>
      </button>

      {open ? (
        <div className="layer" role="dialog" aria-modal="true" aria-label="AI 小助手">
          <button
            type="button"
            className="layer-veil"
            aria-label="关闭"
            onClick={() => setOpen(false)}
          />
          <div className="sheet ai-sheet">
            <header className="sheet-head">
              <div className="sheet-title">
                <span className="crumb">任务助手</span>
                <h2 className="h2">AI 小助手</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="关闭"
                onClick={() => setOpen(false)}
              >
                <CloseIcon />
              </button>
            </header>

            <div className="sheet-body ai-body" ref={bodyRef}>
              <ul className="ai-messages">
                {messages.map((message, index) => (
                  <li key={index} className={`ai-msg is-${message.role}`}>
                    {message.content}
                  </li>
                ))}
                {chat.isPending ? <li className="ai-typing">正在读取你的任务并分析…</li> : null}
              </ul>
              {notice !== null ? <p className="ai-note">{notice}</p> : null}
            </div>

            <div className="ai-quick">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="btn btn-ghost btn-compact"
                  disabled={chat.isPending}
                  onClick={() => void send(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form
              className="ai-composer"
              onSubmit={(event) => {
                event.preventDefault()
                void send(input)
              }}
            >
              <input
                className="input"
                value={input}
                maxLength={2000}
                placeholder="问任务、材料、退回原因…"
                disabled={chat.isPending}
                onChange={(event) => setInput(event.target.value)}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={chat.isPending || input.trim() === ''}
              >
                发送
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}
