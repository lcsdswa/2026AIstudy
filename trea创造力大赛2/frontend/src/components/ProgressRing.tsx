interface ProgressRingProps {
  done: number
  total: number
}

// 直径 48、线宽 3，活动进度共用
export default function ProgressRing({ done, total }: ProgressRingProps) {
  const r = 21
  const c = 2 * Math.PI * r
  const ratio = total > 0 ? Math.min(1, done / total) : 0

  return (
    <svg width="48" height="48" viewBox="0 0 48 48" aria-label={`已完成 ${done} / ${total}`}>
      <circle cx="24" cy="24" r={r} fill="none" stroke="var(--line)" strokeWidth="3" />
      <circle
        cx="24"
        cy="24"
        r={r}
        fill="none"
        stroke="var(--done)"
        strokeWidth="3"
        strokeDasharray={`${c * ratio} ${c}`}
        strokeLinecap="butt"
        transform="rotate(-90 24 24)"
        className="transition-[stroke-dasharray] duration-[280ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
      />
    </svg>
  )
}
