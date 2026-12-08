import { cn } from '@/platform/ui/cn'
import { UI_TEXT } from '@/platform/ui/ui.messages'

type SpinnerProps = {
  size?: 'sm' | 'md' | 'lg'
  /** Announced text; omit (or pass null) when surrounding text already says what is loading. */
  label?: string | null
  className?: string
}

const sizes = { sm: 'size-4', md: 'size-6', lg: 'size-10' }

export function Spinner({ size = 'md', label = UI_TEXT.loading, className }: SpinnerProps) {
  const circle = (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cn('animate-spin', sizes[size], className)}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
  if (label === null) return circle
  return (
    <span role="status" className="inline-flex items-center">
      {circle}
      <span className="sr-only">{label}</span>
    </span>
  )
}
