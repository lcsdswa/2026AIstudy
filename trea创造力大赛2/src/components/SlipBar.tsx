import type { ReactNode } from 'react'

interface SlipBarProps {
  text: string
  action: ReactNode
}

// 便签式催办条：底部固定 64、上边缘 1px dashed，唯一允许的阴影例外改为线条
export default function SlipBar({ text, action }: SlipBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 h-16 border-t border-dashed border-line bg-surface">
      <div className="mx-auto flex h-full max-w-[1080px] items-center gap-3 px-4">
        <span className="tabular flex-1 text-[13px] text-ink-soft">{text}</span>
        {action}
      </div>
    </div>
  )
}
