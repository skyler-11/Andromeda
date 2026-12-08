import type { ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'

import { IconTile } from './IconTile.view'
import type { Tint } from './tone'

type EmptyStateProps = {
  title: ReactNode
  description?: ReactNode
  icon?: IconComponent
  tint?: Tint
  action?: ReactNode
  className?: string
}

export function EmptyState({ title, description, icon, tint = 'primary', action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-3 px-6 py-12 text-center', className)}>
      {icon && <IconTile icon={icon} tint={tint} size="lg" />}
      <p className="text-base font-semibold text-fg">{title}</p>
      {description && <p className="max-w-md text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
