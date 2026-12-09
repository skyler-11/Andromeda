import { SignalIcon } from '@heroicons/react/24/outline'
import { useMemo } from 'react'

import { Badge, Card, DataTable, EmptyState, type Column } from '@/platform/ui'

import { formatVital, VITAL_NAMES, VITAL_TINTS, vitalRows, type VitalRow } from './metrics.format'
import { MONITORING_TEXT } from './monitoring.messages'
import type { Vital } from './system.api'

const TEXT = MONITORING_TEXT.vitals

function VitalCell({ vital }: { vital: Vital | undefined }) {
  if (!vital) return <span className="text-fg-muted">–</span>
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-fg tabular-nums">{formatVital(vital.name, vital.p75)}</span>
        <Badge dot tone={VITAL_TINTS[vital.rating]}>
          {TEXT.ratings[vital.rating]}
        </Badge>
      </div>
      <p className="text-xs text-fg-muted tabular-nums">{TEXT.samples(vital.count)}</p>
    </div>
  )
}

const COLUMNS: Column<VitalRow>[] = [
  {
    key: 'page',
    header: TEXT.page,
    rowHeader: true,
    sortable: true,
    sortValue: (row) => row.page,
    cell: (row) => <code className="text-sm whitespace-nowrap">{row.page}</code>,
  },
  ...VITAL_NAMES.map(
    (name): Column<VitalRow> => ({
      key: name,
      header: <abbr title={TEXT.names[name]}>{name}</abbr>,
      className: 'whitespace-nowrap',
      sortable: true,
      sortValue: (row) => row.metrics[name]?.p75,
      cell: (row) => <VitalCell vital={row.metrics[name]} />,
    }),
  ),
]

/** p75 of each Web Vital per page (route pattern), rated with the web.dev thresholds by the server. */
export function WebVitals({ vitals }: { vitals: readonly Vital[] }) {
  const rows = useMemo(() => vitalRows(vitals), [vitals])
  return (
    <section aria-labelledby="vitals-heading" className="space-y-3">
      <div className="space-y-1">
        <h2 id="vitals-heading" className="text-section text-fg">
          {TEXT.title}
        </h2>
        <p className="text-sm text-fg-muted">{TEXT.description}</p>
      </div>
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={SignalIcon} title={TEXT.emptyTitle} description={TEXT.emptyDescription} />
        </Card>
      ) : (
        <DataTable caption={TEXT.caption} columns={COLUMNS} rows={rows} rowKey={(row) => row.page} defaultSort={{ key: 'page', direction: 'ascending' }} />
      )}
    </section>
  )
}
