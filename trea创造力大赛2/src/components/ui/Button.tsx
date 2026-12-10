import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
}

const base =
  'inline-flex h-11 items-center justify-center rounded-md px-4 text-[15px] transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50'

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-surface',
  secondary: 'border border-line bg-surface text-ink',
}

export default function Button({ variant = 'primary', className = '', ...rest }: ButtonProps) {
  return <button type="button" className={`${base} ${variants[variant]} ${className}`} {...rest} />
}
