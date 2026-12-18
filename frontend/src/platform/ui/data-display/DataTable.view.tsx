import { ChevronDownIcon, ChevronUpDownIcon, ChevronUpIcon } from '@heroicons/react/20/solid'
import { lazy, Suspense, useCallback, useId, useMemo, useState, type ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'
import { Spinner } from '@/platform/ui/core/Spinner.view'
import { staggerStyle } from '@/platform/ui/motion'
import { useFirstReveal } from '@/platform/ui/motion.hook'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { RowActions, type RowAction } from './RowActions.view'
import { useCompactActions } from './rowActions.hook'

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
  /** Keep the last results visible while fetching their replacement. */
  updating?: boolean
  loadingLabel?: string
  empty?: ReactNode
  /**
   * Per-row actions as right-aligned icon buttons. When the table would be wider than its frame,
   * or on narrow screens, they fold into one "More" menu per row, so actions never cause a
   * horizontal scrollbar. Needs `rowLabel`.
   */
  rowActions?: (row: T) => readonly RowAction[]
  /** Always group row actions in a menu, rather than only when space is limited. */
  compactActions?: boolean
  /** Names the row in its "More actions for …" button, e.g. the username. */
  rowLabel?: (row: T) => string
  /** Custom content of the trailing actions cell, for tables whose actions are not icon buttons. */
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
  /**
   * Render only the rows in view, for thousands of rows. Needs maxHeight. The table keeps its
   * semantics: aria-rowcount and aria-rowindex give the real size, and the scroll area is a
   * focusable region, so arrow and page keys scroll it. Every row is rowHeight pixels high, so
   * keep cells to one line.
   */
  virtualize?: { rowHeight: number }
  /** Rows to highlight, e.g. those ticked for a bulk action; the checkbox still states the selection. */
  isRowSelected?: (row: T) => boolean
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
    <button type="button" onClick={onClick} className="-mx-1 inline-flex items-center gap-1 rounded-sm px-1 font-medium transition-colors hover:text-fg">
      {header}
      <Icon aria-hidden="true" className={cn('size-3.5', !direction && 'opacity-60')} />
    </button>
  )
}

// Loaded only by tables that virtualise, so other screens do not download the virtualizer.
const VirtualBody = lazy(() => import('./VirtualBody.view'))

// Opaque header cells so the sticky header hides rows scrolling beneath it.
const headClass = 'sticky top-0 z-10 h-control border-b border-border bg-surface px-cell-x text-xs font-medium whitespace-nowrap text-fg-muted'
const cellClass = 'px-cell-x py-cell-y align-middle'

/**
 * Accessible table (Linear density): hairline frame, sticky header, rows of the user's density,
 * sortable headers (`aria-sort`), right-aligned row actions and loading/empty states.
 */
export function DataTable<T>(props: DataTableProps<T>) {
  const { columns, rows, rowKey, caption, showCaption = false, loading = false, rowActions, actions } = props
  const [ownSort, setOwnSort] = useState<SortState | null>(props.defaultSort ?? null)
  const controlled = props.onSortChange !== undefined
  const sort = controlled ? (props.sort ?? null) : ownSort
  const shown = useMemo(() => (controlled ? rows : sortRows(rows, columns, sort)), [controlled, rows, columns, sort])
  const hasActions = Boolean(rowActions || actions)
  const columnCount = columns.length + (hasActions ? 1 : 0)
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null)
  const [measure, responsiveCompact] = useCompactActions(Boolean(rowActions) && !props.compactActions, shown)
  const compact = Boolean(props.compactActions) || responsiveCompact
  const frameRef = useCallback(
    (element: HTMLDivElement | null) => {
      setScrollElement(element)
      measure(element)
    },
    [measure],
  )
  const captionId = useId()
  const virtual = props.virtualize && props.maxHeight ? props.virtualize : undefined
  // The first rows to arrive slide in one after another (not virtual rows, not under reduced motion).
  const reveal = useFirstReveal(shown.length > 0) && !virtual

  function toggleSort(key: string) {
    const direction: SortDirection = sort?.key === key && sort.direction === 'ascending' ? 'descending' : 'ascending'
    props.onSortChange?.({ key, direction })
    if (!controlled) setOwnSort({ key, direction })
  }

  const message = (content: ReactNode) => (
    <tr>
      <td colSpan={columnCount} className="px-4 py-10 text-center text-fg-muted">
        {content}
      </td>
    </tr>
  )

  return (
    <div
      ref={frameRef}
      className={cn('overflow-auto rounded-md border border-border bg-surface', props.className)}
      style={props.maxHeight ? { maxHeight: props.maxHeight } : undefined}
      data-actions={rowActions ? (compact ? 'menu' : 'buttons') : undefined}
      // A scrolling region must be reachable by keyboard; named after the table.
      {...(props.maxHeight ? { tabIndex: 0, role: 'region', 'aria-labelledby': captionId } : {})}
    >
      {props.updating && <p role="status" className="px-4 py-2 text-sm text-fg-muted">{UI_TEXT.updating}</p>}
      <table className="w-full text-left text-sm" aria-busy={loading || props.updating || undefined} aria-rowcount={virtual ? shown.length + 1 : undefined}>
        <caption id={captionId} className={showCaption ? 'px-4 py-3 text-left text-section' : 'sr-only'}>
          {caption}
          {virtual && (
            <>
              {' '}
              <span className="sr-only">{UI_TEXT.rowCount(shown.length)}</span>
            </>
          )}
        </caption>
        <thead>
          <tr aria-rowindex={virtual ? 1 : undefined}>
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
            {hasActions && (
              <th scope="col" className={cn(headClass, 'w-px text-right')}>
                <span className={cn(rowActions && compact && 'sr-only')}>{props.actionsHeader ?? UI_TEXT.actions}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {loading &&
            shown.length === 0 &&
            message(
              <span role="status" className="inline-flex items-center gap-2">
                <Spinner size="sm" label={null} />
                {props.loadingLabel ?? UI_TEXT.loading}
              </span>,
            )}
          {!loading && !props.updating && shown.length === 0 && message(props.empty ?? UI_TEXT.noResults)}
          {virtual ? (
            <Suspense fallback={message(<Spinner size="sm" label={props.loadingLabel ?? UI_TEXT.loading} />)}>
              <VirtualBody
                rows={shown}
                scrollElement={scrollElement}
                rowHeight={virtual.rowHeight}
                columnCount={columnCount}
                renderRow={(row, index) => renderRow(row as T, index)}
              />
            </Suspense>
          ) : (
            shown.map((row, index) => renderRow(row, index))
          )}
        </tbody>
      </table>
    </div>
  )

  function renderRow(row: T, index: number) {
    const selected = props.isRowSelected?.(row) ?? false
    return (
      <tr
        key={rowKey(row)}
        aria-rowindex={virtual ? index + 2 : undefined}
        data-selected={selected || undefined}
        className={cn(
          'h-row border-t border-border transition-colors first:border-t-0',
          // Muted cell text is too faint on the accent tint (under 4.5:1 in dark mode): lift it.
          selected ? 'bg-accent-quiet [&_.text-fg-muted]:text-fg' : 'hover:bg-row-hover',
          reveal && 'animate-row-enter',
        )}
        // Virtual rows have one fixed height, so offsets stay exact without measuring each row.
        style={virtual ? { height: virtual.rowHeight } : reveal ? staggerStyle(index) : undefined}
      >
        {columns.map((column) =>
          column.rowHeader ? (
            <th key={column.key} scope="row" className={cn(cellClass, 'font-medium text-fg', column.className)}>
              {column.cell(row)}
            </th>
          ) : (
            <td key={column.key} className={cn(cellClass, column.className)}>
              {column.cell(row)}
            </td>
          ),
        )}
        {hasActions && (
          <td className="px-[calc(var(--spacing-cell-x)-4px)] py-[calc(var(--spacing-cell-y)/2)] align-middle">
            <div className="flex justify-end gap-0.5">
              {rowActions ? <RowActions actions={rowActions(row)} rowLabel={props.rowLabel?.(row) ?? String(rowKey(row))} compact={compact} /> : actions?.(row)}
            </div>
          </td>
        )}
      </tr>
    )
  }
}
