import { useMemo } from 'react'

import { Badge } from '@/platform/ui/core/Badge.view'
import type { Tint } from '@/platform/ui/core/tone'
import { DataTable, type Column } from '@/platform/ui/data-display/DataTable.view'

import { GallerySection } from './samples.view'

type Row = { id: number; reference: string; owner: string; status: 'Open' | 'Approved' | 'Rejected'; amount: number }

const OWNERS = ['Ada Lovelace', 'Grace Hopper', 'Alan Turing', 'Katherine Johnson', 'Edsger Dijkstra', 'Barbara Liskov']
const STATUSES: Row['status'][] = ['Open', 'Approved', 'Rejected']
const STATUS_TINTS: Record<Row['status'], Tint> = { Open: 'info', Approved: 'success', Rejected: 'danger' }
export const VIRTUAL_SAMPLE_ROWS = 10_000

function makeRows(count: number): Row[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    reference: `REQ-${String(index + 1).padStart(5, '0')}`,
    owner: OWNERS[index % OWNERS.length] as string,
    status: STATUSES[(index * 7) % STATUSES.length] as Row['status'],
    amount: ((index * 7919) % 100_000) / 100,
  }))
}

const COLUMNS: Column<Row>[] = [
  { key: 'reference', header: 'Reference', rowHeader: true, sortable: true, sortValue: (row) => row.id, cell: (row) => row.reference },
  { key: 'owner', header: 'Owner', sortable: true, sortValue: (row) => row.owner, cell: (row) => row.owner },
  { key: 'status', header: 'Status', cell: (row) => <Badge tone={STATUS_TINTS[row.status]}>{row.status}</Badge> },
  {
    key: 'amount',
    header: 'Amount',
    sortable: true,
    sortValue: (row) => row.amount,
    className: 'text-right tabular-nums',
    cell: (row) => row.amount.toLocaleString(undefined, { minimumFractionDigits: 2 }),
  },
]

/** 10,000 rows through `virtualize`: only the rows in view are in the DOM. */
export function VirtualTableSample() {
  const rows = useMemo(() => makeRows(VIRTUAL_SAMPLE_ROWS), [])
  return (
    <GallerySection title="Virtualised table (10,000 rows)">
      <p className="text-sm text-fg-muted">
        For long lists that cannot be paged. Focus the table and use the arrow and Page keys to scroll; sorting still covers every row.
      </p>
      <DataTable
        caption="Virtualised requests"
        columns={COLUMNS}
        rows={rows}
        rowKey={(row) => row.id}
        maxHeight="28rem"
        virtualize={{ rowHeight: 53 }}
      />
    </GallerySection>
  )
}
