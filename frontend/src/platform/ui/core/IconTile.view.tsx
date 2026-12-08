import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'

import { tintClass, type Tint } from './tone'

type IconTileProps = {
  icon: IconComponent
  tint?: Tint
  size?: 'sm' | 'md' | 'lg'
  /** Filled with the tint's solid colour, e.g. for the active navigation entry. */
  solid?: boolean
  className?: string
}

const sizes = { sm: 'size-8 rounded-lg [&>svg]:size-4', md: 'size-10 rounded-xl [&>svg]:size-5', lg: 'size-12 rounded-2xl [&>svg]:size-6' }

/** A decorative icon in a rounded, tinted square. Icons meet 4.5:1 on their tile in both themes. */
export function IconTile({ icon: Icon, tint = 'primary', size = 'md', solid = false, className }: IconTileProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center transition-colors',
        solid ? 'bg-(--tint-solid) text-(--tint-on-solid) elevate-sm' : 'bg-(--tint-tile) text-(--tint-fg)',
        tintClass[tint],
        sizes[size],
        className,
      )}
    >
      <Icon />
    </span>
  )
}
