import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/20/solid'

import { cn } from '@/platform/ui/cn'
import { Button } from '@/platform/ui/core/Button.view'
import { pageSummary, UI_TEXT } from '@/platform/ui/ui.messages'

type PaginationProps = {
  /** 1-based current page, as in the API's page envelope. */
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  /** Total item count, shown as "- 26 users" with `itemLabel`. */
  total?: number
  itemLabel?: { one: string; other: string }
  /** Highest page the API accepts; Next stops there even if more pages exist. */
  maxPage?: number
  disabled?: boolean
  className?: string
}

/** Previous/next pager for server-side pages (`page`, `totalPages`, `total`). */
export function Pagination({ page, totalPages, onPageChange, total, itemLabel, maxPage, disabled = false, className }: PaginationProps) {
  const atEnd = page >= totalPages || (maxPage !== undefined && page >= maxPage)
  const count = total !== undefined && itemLabel ? ` - ${total} ${total === 1 ? itemLabel.one : itemLabel.other}` : ''
  return (
    <nav aria-label={UI_TEXT.pagination} className={cn('flex flex-wrap items-center gap-3 text-sm', className)}>
      <span className="text-fg-muted">{`${pageSummary(page, totalPages)}${count}`}</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" icon={ChevronLeftIcon} disabled={disabled || page <= 1} onClick={() => onPageChange(page - 1)}>
          {UI_TEXT.previous}
        </Button>
        <Button
          variant="outline"
          size="sm"
          icon={ChevronRightIcon}
          iconPosition="end"
          disabled={disabled || atEnd}
          onClick={() => onPageChange(page + 1)}
        >
          {UI_TEXT.next}
        </Button>
      </div>
    </nav>
  )
}
