import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'

import { tintClass, type Tint } from './tone'

type IconTileProps = {
  icon: IconComponent
  /** Neutral by default; use a status tint only when the tile carries that status. */
  tint?: Tint
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const sizes = { sm: 'size-8 rounded-md [&>svg]:size-4', md: 'size-10 rounded-lg [&>svg]:size-5', lg: 'size-12 rounded-lg [&>svg]:size-6' }

/** A decorative icon in a soft tile (empty states, landing tiles). Icons meet 4.5:1 on their tile. */
export function IconTile({ icon: Icon, tint = 'neutral', size = 'md', className }: IconTileProps) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center bg-(--tint-tile) text-(--tint-fg)', tintClass[tint], sizes[size], className)}
    >
      <Icon />
    </span>
  )
}
