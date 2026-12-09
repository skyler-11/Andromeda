import type { ReactNode, Ref } from 'react'

import { cn } from '@/platform/ui/cn'

type PageHeaderProps = {
  title: ReactNode
  /** One line under the title. */
  description?: ReactNode
  /** The page's primary action (and at most a secondary one), on the right. */
  actions?: ReactNode
  /** Breadcrumb or other content above the title. */
  eyebrow?: ReactNode
  /** Lets a screen move focus to the title after an action, e.g. on save. */
  titleRef?: Ref<HTMLHeadingElement>
  className?: string
}

/** The page's single <h1>: title and description on the left, the primary action on the right. */
export function PageHeader({ title, description, actions, eyebrow, titleRef, className }: PageHeaderProps) {
  return (
    <header className={cn('space-y-3', className)}>
      {eyebrow}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="text-title text-fg">
            {title}
          </h1>
          {description && <p className="text-sm text-fg-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
