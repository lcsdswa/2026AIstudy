import type { ReactNode } from 'react'

interface HeaderProps {
  title: string
  status?: ReactNode
}

// 执行单抬头：活动名 + 一行状态句，不用 hero 大图
export default function Header({ title, status }: HeaderProps) {
  return (
    <header className="pb-4">
      <h1 className="text-[32px] font-bold leading-[1.15] tracking-[-0.02em] text-ink">{title}</h1>
      {status && <div className="tabular mt-2 text-[15px] text-ink-soft">{status}</div>}
    </header>
  )
}
