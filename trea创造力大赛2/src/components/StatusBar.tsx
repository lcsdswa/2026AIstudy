interface StatusBarProps {
  done: number
  total: number
}

// 进度条宽度过渡 280ms，统一 ease-out-expo
export default function StatusBar({ done, total }: StatusBarProps) {
  const ratio = total > 0 ? Math.min(1, done / total) : 0

  return (
    <div className="h-1 w-full bg-quiet" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
      <div
        className="h-1 bg-done transition-[width] duration-[280ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  )
}
