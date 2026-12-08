import type { ReactNode, Ref } from 'react'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'

import { IconTile } from './IconTile.view'
import type { Tint } from './tone'

type PageHeaderProps = {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  /** Breadcrumb or other content above the title. */
  eyebrow?: ReactNode
  /** Optional icon in a tinted tile beside the title. */
  icon?: IconComponent
  tint?: Tint
  /** Lets a screen move focus to the title after an action, e.g. on save. */
  titleRef?: Ref<HTMLHeadingElement>
  className?: string
}

/** The page's single <h1>, with optional description and primary actions. */
export function PageHeader({ title, description, actions, eyebrow, icon, tint, titleRef, className }: PageHeaderProps) {
  return (
    <header className={cn('space-y-2', className)}>
      {eyebrow}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          {icon && <IconTile icon={icon} tint={tint} size="lg" className="max-sm:hidden" />}
          <div className="min-w-0 space-y-1">
            <h1
              ref={titleRef}
              tabIndex={titleRef ? -1 : undefined}
              className="text-2xl font-bold tracking-tight text-fg sm:text-3xl"
            >
              {title}
            </h1>
            {description && <p className="text-fg-muted">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </div>
    </header>
  )
}
