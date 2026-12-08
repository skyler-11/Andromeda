import { ChevronRightIcon } from '@heroicons/react/20/solid'
import { Link } from 'react-router'

import { cn } from '@/platform/ui/cn'
import { UI_TEXT } from '@/platform/ui/ui.messages'

export type BreadcrumbItem = { label: string; to?: string }

/** Trail of links; the last item is the current page (`aria-current="page"`). */
export function Breadcrumb({ items, className }: { items: readonly BreadcrumbItem[]; className?: string }) {
  return (
    <nav aria-label={UI_TEXT.breadcrumb} className={className}>
      <ol className="flex flex-wrap items-center gap-1 text-sm text-fg-muted">
        {items.map((item, index) => {
          const current = index === items.length - 1
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1">
              {index > 0 && <ChevronRightIcon aria-hidden="true" className="size-4" />}
              {item.to && !current ? (
                <Link to={item.to} className="text-accent underline-offset-2 hover:underline">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={current ? 'page' : undefined} className={cn(current && 'font-medium text-fg')}>
                  {item.label}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
