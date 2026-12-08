import { useVirtualizer } from '@tanstack/react-virtual'
import type { ReactNode } from 'react'

export type VirtualBodyProps = {
  rows: readonly unknown[]
  /** State, not a ref: the container mounts after this child's effects, and must re-render it. */
  scrollElement: HTMLDivElement | null
  rowHeight: number
  columnCount: number
  renderRow: (row: unknown, index: number) => ReactNode
}

/** The rows in view plus spacer rows standing in for the rest, so the scrollbar stays true. */
export default function VirtualBody({ rows, scrollElement, rowHeight, columnCount, renderRow }: VirtualBodyProps) {
  // The compiler leaves this component unmemoized, which is what the virtualizer needs: it
  // re-renders on every scroll with fresh measurements.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollElement,
    estimateSize: () => rowHeight,
    overscan: 12,
  })
  const items = virtualizer.getVirtualItems()
  const before = items[0]?.start ?? 0
  const after = Math.max(0, virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0))
  const spacer = (height: number) => (
    <tr aria-hidden="true">
      <td colSpan={columnCount} className="p-0" style={{ height }} />
    </tr>
  )
  return (
    <>
      {before > 0 && spacer(before)}
      {items.map((item) => renderRow(rows[item.index], item.index))}
      {after > 0 && spacer(after)}
    </>
  )
}
