import { cn } from '@/platform/ui/cn'

import { initials } from './initials'

type BrandMarkProps = {
  name: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const sizes = { sm: 'size-7 rounded-md text-xs', md: 'size-10 rounded-lg text-sm', lg: 'size-14 rounded-xl text-lg' }

/** Generated monogram of the app name in the brand colour; decorative, as the name is always written next to it. */
export function BrandMark({ name, size = 'md', className }: BrandMarkProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center bg-mark font-semibold tracking-tight text-on-mark select-none',
        sizes[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}
