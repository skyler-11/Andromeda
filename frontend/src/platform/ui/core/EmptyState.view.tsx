import type { ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'

type EmptyStateProps = {
  title: ReactNode
  description?: ReactNode
  icon?: IconComponent
  action?: ReactNode
  className?: string
}

export function EmptyState({ title, description, icon: Icon, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-2 px-4 py-10 text-center', className)}>
      {Icon && <Icon className="size-10 text-fg-muted" />}
      <p className="font-semibold text-fg">{title}</p>
      {description && <p className="max-w-md text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
