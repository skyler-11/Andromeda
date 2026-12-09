import { useState } from 'react'

import { cn } from '@/platform/ui/cn'

import { initials } from './initials'

type BrandMarkProps = {
  name: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

/** The app's icon (frontend/public): replace the file to rebrand, delete it to use the monogram. */
export const BRAND_MARK_SRC = '/brand-mark.svg'

const sizes = { sm: 'size-7 rounded-md text-xs', md: 'size-10 rounded-lg text-sm', lg: 'size-14 rounded-xl text-lg' }

/**
 * The app's icon, or a monogram of its name in the brand colour when the icon file is missing.
 * Decorative, as the name is always written next to it.
 */
export function BrandMark({ name, size = 'md', className }: BrandMarkProps) {
  const [missing, setMissing] = useState(false)
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden select-none',
        missing && 'bg-mark font-display font-bold text-on-mark',
        sizes[size],
        className,
      )}
    >
      {missing ? (
        initials(name)
      ) : (
        <img src={BRAND_MARK_SRC} alt="" draggable={false} className="size-full" onError={() => setMissing(true)} />
      )}
    </span>
  )
}