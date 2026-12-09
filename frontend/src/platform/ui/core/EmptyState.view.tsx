import type { ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'

import { IconTile } from './IconTile.view'
import type { Tint } from './tone'

type EmptyStateProps = {
  title: ReactNode
  /** One line: why it is empty. */
  description?: ReactNode
  icon?: IconComponent
  /** Neutral by default; a status tint when the emptiness is good or bad news (e.g. "No errors"). */
  tint?: Tint
  /** The next step, usually one button. */
  action?: ReactNode
  className?: string
}

/** An icon in a soft tile, a one-line reason and the next action. */
export function EmptyState({ title, description, icon, tint = 'neutral', action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-2 px-6 py-12 text-center', className)}>
      {icon && <IconTile icon={icon} tint={tint} size="lg" className="mb-2" />}
      <p className="text-section text-fg">{title}</p>
      {description && <p className="max-w-md text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}
