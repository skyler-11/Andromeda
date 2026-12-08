import { ChevronDownIcon, ChevronUpDownIcon, ChevronUpIcon } from '@heroicons/react/20/solid'
import { useMemo, useState, type ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'
import { Spinner } from '@/platform/ui/core/Spinner.view'
import { UI_TEXT } from '@/platform/ui/ui.messages'

export type SortDirection = 'ascending' | 'descending'
export type SortState = { key: string; direction: SortDirection }

export type Column<T> = {
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  /** Makes the header a sort button. Client-side sorting also needs `sortValue`. */
  sortable?: boolean
  sortValue?: (row: T) => string | number | null | undefined
  /** Render cells of this column as row headers (`<th scope="row">`); use for the name column. */
  rowHeader?: boolean
  className?: string
}

export type DataTableProps<T> = {
  columns: readonly Column<T>[]
  rows: readonly T[]
  rowKey: (row: T) => string | number
  /** Table name for screen readers; visually hidden unless `showCaption`. */
  caption: ReactNode
  showCaption?: boolean
  loading?: boolean
  loadingLabel?: string
  empty?: ReactNode
  /** Per-row action buttons, shown in a trailing column. */
  actions?: (row: T) => ReactNode
  actionsHeader?: string
  /**
   * Controlled sort for server-side sorting: rows are shown as given. Without `onSortChange`
   * the table sorts rows itself using each column's `sortValue`.
   */
  sort?: SortState | null
  onSortChange?: (sort: SortState) => void
  defaultSort?: SortState
  /** Limits the height (e.g. '32rem') so the table scrolls under its sticky header. */
  maxHeight?: string
  className?: string
}

function compare(a: string | number | null | undefined, b: string | number | null | undefined): number {
  if (a === b) return 0
  if (a === null || a === undefined) return 1
  if (b === null || b === undefined) return -1
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))
}

function sortRows<T>(rows: readonly T[], columns: readonly Column<T>[], sort: SortState | null): readonly T[] {
  const sortValue = columns.find((column) => column.key === sort?.key)?.sortValue
  if (!sort || !sortValue) return rows
  const factor = sort.direction === 'ascending' ? 1 : -1
  return [...rows].sort((a, b) => factor * compare(sortValue(a), sortValue(b)))
}

function SortHeader({ header, direction, onClick }: { header: ReactNode; direction?: SortDirection; onClick: () => void }) {
  const Icon = direction === 'ascending' ? ChevronUpIcon : direction === 'descending' ? ChevronDownIcon : ChevronUpDownIcon
  return (
    <button type="button" onClick={onClick} className="-mx-1 inline-flex items-center gap-1 rounded px-1 font-semibold transition-colors hover:text-fg">
      {header}
      <Icon aria-hidden="true" className={cn('size-4', !direction && 'text-fg-muted')} />
    </button>
  )
}

// Opaque header cells so the sticky header hides rows scrolling beneath it.
const headClass = 'sticky top-0 z-10 bg-table-head px-4 py-3 text-xs font-semibold tracking-wide whitespace-nowrap'

/** Accessible table with typed columns, sortable headers (`aria-sort`), row actions and states. */
export function DataTable<T>(props: DataTableProps<T>) {
  const { columns, rows, rowKey, caption, showCaption = false, loading = false, actions } = props
  const [ownSort, setOwnSort] = useState<SortState | null>(props.defaultSort ?? null)
  const controlled = props.onSortChange !== undefined
  const sort = controlled ? (props.sort ?? null) : ownSort
  const shown = useMemo(() => (controlled ? rows : sortRows(rows, columns, sort)), [controlled, rows, columns, sort])
  const columnCount = columns.length + (actions ? 1 : 0)

  function toggleSort(key: string) {
    const direction: SortDirection = sort?.key === key && sort.direction === 'ascending' ? 'descending' : 'ascending'
    props.onSortChange?.({ key, direction })
    if (!controlled) setOwnSort({ key, direction })
  }

  const message = (content: ReactNode) => (
    <tr>
      <td colSpan={columnCount} className="px-4 py-12 text-center text-fg-muted">
        {content}
      </td>
    </tr>
  )

  return (
    <div
      className={cn('overflow-auto rounded-2xl border border-border bg-surface elevate-md', props.className)}
      style={props.maxHeight ? { maxHeight: props.maxHeight } : undefined}
    >
      <table className="w-full text-left text-sm" aria-busy={loading || undefined}>
        <caption className={showCaption ? 'px-5 py-4 text-left font-semibold' : 'sr-only'}>{caption}</caption>
        <thead className="text-fg-muted">
          <tr>
            {columns.map((column) => {
              const direction = sort?.key === column.key ? sort.direction : undefined
              return (
                <th key={column.key} scope="col" aria-sort={direction} className={cn(headClass, column.className)}>
                  {column.sortable ? (
                    <SortHeader header={column.header} direction={direction} onClick={() => toggleSort(column.key)} />
                  ) : (
                    column.header
                  )}
                </th>
              )
            })}
            {actions && (
              <th scope="col" className={cn(headClass, 'text-right')}>
                {props.actionsHeader ?? UI_TEXT.actions}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {loading && shown.length === 0 &&
            message(
              <span role="status" className="inline-flex items-center gap-2">
                <Spinner size="sm" label={null} />
                {props.loadingLabel ?? UI_TEXT.loading}
              </span>,
            )}
          {!loading && shown.length === 0 && message(props.empty ?? UI_TEXT.noResults)}
          {shown.map((row) => (
            <tr key={rowKey(row)} className="border-t border-border transition-colors even:bg-surface-muted/30 hover:bg-row-hover">
              {columns.map((column) =>
                column.rowHeader ? (
                  <th key={column.key} scope="row" className={cn('px-4 py-3.5 font-semibold text-fg', column.className)}>
                    {column.cell(row)}
                  </th>
                ) : (
                  <td key={column.key} className={cn('px-4 py-3.5', column.className)}>
                    {column.cell(row)}
                  </td>
                ),
              )}
              {actions && (
                <td className="px-4 py-2">
                  <div className="flex justify-end gap-1">{actions(row)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
