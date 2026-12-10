import type { InputHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
}

export default function Input({ label, error, id, className = '', ...rest }: InputProps) {
  const inputId = id ?? `field-${label}`

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-[13px] text-ink-soft">
        {label}
      </label>
      <input
        id={inputId}
        className={`h-11 rounded-md border border-line bg-surface px-3 text-[15px] text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className}`}
        aria-invalid={Boolean(error)}
        {...rest}
      />
      {/* 校验失败显示在字段下方，不弹全局 toast */}
      {error && <span className="text-[13px] text-late">{error}</span>}
    </div>
  )
}
