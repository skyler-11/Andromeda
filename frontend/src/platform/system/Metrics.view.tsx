import { CheckBadgeIcon } from '@heroicons/react/24/outline'
import { useCallback } from 'react'
import { Link } from 'react-router'

import { FormError } from '@/platform/auth/form.view'
import { Badge, Button, Card, CopyButton, DataTable, EmptyState, Skeleton, type Column } from '@/platform/ui'

import { MONITORING_TEXT } from './monitoring.messages'
import { RuntimeCharts, RuntimeFacts, TrafficCharts } from './PerformanceCharts.view'
import { RemoteSection } from './RemoteSection.view'
import { fetchSystemStatus, type RecentError, type RouteMetric } from './system.api'
import { formatMs, SLOW_P95_MS } from './system.format'
import { SYSTEM_STATUS_KEY, useMetrics, useRemote } from './system.hook'
import { SYSTEM_TEXT } from './system.messages'
import { systemTabSearch } from './system.tabs'
import { WebVitals } from './WebVitals.view'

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

/** Live charts and runtime facts; its own loading and error states, so route timings still show. */
function LiveMetrics({ metrics }: { metrics: ReturnType<typeof useMetrics> }) {
  const { state } = metrics
  if (state.status === 'loading') return <Skeleton lines={6} label={MONITORING_TEXT.signals.loading} />
  if (state.status === 'error') {
    return (
      <div className="space-y-2">
        <FormError error={state.error} />
        <Button variant="outline" size="sm" onClick={metrics.reload}>
          {SYSTEM_TEXT.retry}
        </Button>
      </div>
    )
  }
  const data = state.data
  return (
    <>
      <TrafficCharts traffic={data.traffic} />
      <RuntimeCharts history={data.runtimeHistory} />
      <RuntimeFacts runtime={data.runtime} metrics={data} />
    </>
  )
}

export function PerformanceTab() {
  const remote = useRemote(SYSTEM_STATUS_KEY, fetchSystemStatus)
  const metrics = useMetrics()
  const { reload: reloadStatus } = remote
  const { reload: reloadMetrics } = metrics
  const reload = useCallback(() => {
    reloadStatus()
    reloadMetrics()
  }, [reloadStatus, reloadMetrics])
  const vitals = metrics.state.status === 'ready' ? metrics.state.data.vitals : undefined
  return (
    <RemoteSection remote={{ ...remote, reload }}>
      {(data) => (
        <div className="space-y-section">
          <LiveMetrics metrics={metrics} />
          <section aria-labelledby="timings-heading" className="space-y-3">
            <div className="space-y-1">
              <h2 id="timings-heading" className="text-section text-fg">
                {PERF.title}
              </h2>
              <p className="text-sm text-fg-muted">{PERF.note}</p>
            </div>
            <DataTable
              caption={PERF.caption}
              columns={ROUTE_COLUMNS}
              rows={data.routes}
              rowKey={(row) => `${row.method} ${row.route}`}
              defaultSort={{ key: 'count', direction: 'descending' }}
              empty={PERF.empty}
            />
          </section>
          {vitals && <WebVitals vitals={vitals} />}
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
