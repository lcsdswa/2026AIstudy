import type { ReactNode } from 'react'

interface ChipProps {
  children: ReactNode
  selected?: boolean
  onClick?: () => void
}

// 22px 高、radius 4（不是胶囊），quiet 底 + caption 字
export default function Chip({ children, selected = false, onClick }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`inline-flex h-[22px] items-center rounded-sm px-2 text-[11px] ${
        selected ? 'bg-accent text-surface' : 'bg-quiet text-ink-soft'
      }`}
    >
      {children}
    </button>
  )
}
