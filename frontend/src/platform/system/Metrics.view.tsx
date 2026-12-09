import { CheckBadgeIcon } from '@heroicons/react/24/outline'
import { Link } from 'react-router'

import { Badge, Card, CopyButton, DataTable, EmptyState, type Column } from '@/platform/ui'

import { RemoteSection } from './RemoteSection.view'
import { fetchSystemStatus, type RecentError, type RouteMetric } from './system.api'
import { formatMs, SLOW_P95_MS } from './system.format'
import { SYSTEM_STATUS_KEY, useRemote } from './system.hook'
import { SYSTEM_TEXT } from './system.messages'
import { systemTabSearch } from './system.tabs'

const PERF = SYSTEM_TEXT.performance
const ERRORS = SYSTEM_TEXT.errors

const ms = (key: keyof Pick<RouteMetric, 'p50Ms' | 'p99Ms' | 'maxMs'>, header: string): Column<RouteMetric> => ({
  key,
  header,
  sortable: true,
  sortValue: (row) => row[key],
  className: 'text-right tabular-nums whitespace-nowrap',
  cell: (row) => formatMs(row[key]),
})

const ROUTE_COLUMNS: Column<RouteMetric>[] = [
  {
    key: 'route',
    header: PERF.columns.route,
    rowHeader: true,
    sortable: true,
    sortValue: (row) => row.route,
    cell: (row) => (
      <code className="text-sm">
        <span className="font-semibold">{row.method}</span> {row.route}
      </code>
    ),
  },
  { key: 'count', header: PERF.columns.count, sortable: true, sortValue: (row) => row.count, className: 'text-right tabular-nums', cell: (row) => row.count.toLocaleString() },
  {
    key: 'errors',
    header: PERF.columns.errors,
    sortable: true,
    sortValue: (row) => row.serverErrors,
    className: 'text-right tabular-nums',
    cell: (row) => (row.serverErrors > 0 ? <Badge tone="danger">{row.serverErrors}</Badge> : 0),
  },
  ms('p50Ms', PERF.columns.p50),
  {
    key: 'p95',
    header: PERF.columns.p95,
    sortable: true,
    sortValue: (row) => row.p95Ms,
    className: 'text-right tabular-nums whitespace-nowrap',
    cell: (row) =>
      row.p95Ms >= SLOW_P95_MS ? (
        <Badge dot tone="warning">
          {formatMs(row.p95Ms)} <span className="sr-only">({PERF.slow})</span>
        </Badge>
      ) : (
        formatMs(row.p95Ms)
      ),
  },
  ms('p99Ms', PERF.columns.p99),
  ms('maxMs', PERF.columns.max),
]

export function PerformanceTab() {
  const remote = useRemote(SYSTEM_STATUS_KEY, fetchSystemStatus)
  return (
    <RemoteSection remote={remote}>
      {(data) => (
        <div className="space-y-3">
          <p className="text-sm text-fg-muted">{PERF.note}</p>
          <DataTable
            caption={PERF.caption}
            columns={ROUTE_COLUMNS}
            rows={data.routes}
            rowKey={(row) => `${row.method} ${row.route}`}
            defaultSort={{ key: 'count', direction: 'descending' }}
            empty={PERF.empty}
          />
        </div>
      )}
    </RemoteSection>
  )
}

const ERROR_COLUMNS: Column<RecentError>[] = [
  { key: 'at', header: ERRORS.columns.at, rowHeader: true, className: 'whitespace-nowrap', cell: (row) => new Date(row.at).toLocaleString() },
  {
    key: 'route',
    header: ERRORS.columns.route,
    cell: (row) => (
      <code className="text-sm">
        <span className="font-semibold">{row.method}</span> {row.route}
      </code>
    ),
  },
  { key: 'error', header: ERRORS.columns.error, cell: (row) => <code className="text-sm text-danger-soft-fg">{row.error}</code> },
  {
    key: 'requestId',
    header: ERRORS.columns.requestId,
    cell: (row) =>
      row.requestId ? (
        <span className="inline-flex items-center gap-1">
          <Link
            to={{ search: systemTabSearch('logs', row.requestId) }}
            aria-label={ERRORS.showInLogs(row.requestId)}
            className="font-mono text-code text-accent underline-offset-2 hover:underline"
          >
            {row.requestId}
          </Link>
          <CopyButton value={row.requestId} label={ERRORS.copy(row.requestId)} />
        </span>
      ) : (
        ERRORS.none
      ),
  },
]

export function ErrorsTab() {
  const remote = useRemote(SYSTEM_STATUS_KEY, fetchSystemStatus)
  return (
    <RemoteSection remote={remote}>
      {(data) =>
        data.recentErrors.length === 0 ? (
          <Card>
            <EmptyState icon={CheckBadgeIcon} tint="success" title={ERRORS.emptyTitle} description={ERRORS.emptyDescription} />
          </Card>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-fg-muted">{ERRORS.hint}</p>
            <DataTable caption={ERRORS.caption} columns={ERROR_COLUMNS} rows={data.recentErrors} rowKey={(row) => `${row.at}-${row.requestId}`} />
          </div>
        )
      }
    </RemoteSection>
  )
}
