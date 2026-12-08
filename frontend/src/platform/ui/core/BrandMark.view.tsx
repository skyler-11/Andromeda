import { cn } from '@/platform/ui/cn'

import { initials } from './initials'

type BrandMarkProps = {
  name: string
  size?: 'sm' | 'md' | 'lg'
  /** "glass" for placement on the gradient top bar; "gradient" on ordinary surfaces. */
  variant?: 'gradient' | 'glass'
  className?: string
}

const sizes = { sm: 'size-8 rounded-lg text-sm', md: 'size-10 rounded-xl text-base', lg: 'size-16 rounded-2xl text-2xl' }

/** Generated monogram of the app name; decorative, as the name is always written next to it. */
export function BrandMark({ name, size = 'md', variant = 'gradient', className }: BrandMarkProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-bold tracking-tight text-on-header select-none',
        variant === 'gradient'
          ? 'bg-linear-135 from-(--app-header-from) to-(--app-header-to) elevate-md'
          : 'bg-white/15 ring-1 ring-white/25 ring-inset backdrop-blur-sm',
        sizes[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}
