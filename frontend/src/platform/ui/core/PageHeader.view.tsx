import type { ReactNode, Ref } from 'react'

import { cn } from '@/platform/ui/cn'

type PageHeaderProps = {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  /** Breadcrumb or other content above the title. */
  eyebrow?: ReactNode
  /** Lets a screen move focus to the title after an action, e.g. on save. */
  titleRef?: Ref<HTMLHeadingElement>
  className?: string
}

/** The page's single <h1>, with optional description and primary actions. */
export function PageHeader({ title, description, actions, eyebrow, titleRef, className }: PageHeaderProps) {
  return (
    <header className={cn('space-y-2', className)}>
      {eyebrow}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="text-2xl font-semibold text-fg">
            {title}
          </h1>
          {description && <p className="text-fg-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </div>
    </header>
  )
}
