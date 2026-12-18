import { useCallback } from 'react'
import { Link } from 'react-router'

import { FormError } from '@/platform/auth/form.view'
import { Badge, Button, Card, CardBody, CardHeader, Skeleton } from '@/platform/ui'

import { MONITORING_TEXT } from './monitoring.messages'
import { RemoteSection } from './RemoteSection.view'
import { OpenAlertsBanner, SignalCards } from './Signals.view'
import { fetchSystemStatus, type SystemStatus } from './system.api'
import { formatBytes, formatDuration, jobStatus } from './system.format'
import { SYSTEM_STATUS_KEY, useMetrics, useRemote } from './system.hook'
import { SYSTEM_TEXT as TEXT } from './system.messages'
import { systemTabSearch } from './system.tabs'

function Overview({ data, metrics }: { data: SystemStatus; metrics: MetricsRemote }) {
  const { app, database, latestBackup } = data
  const live = metrics.state.status === 'ready' ? metrics.state.data : undefined
  return (
    <div className="space-y-section">
      {live && <OpenAlertsBanner count={live.openAlerts} />}
      {live ? (
        <SignalCards metrics={live} />
      ) : metrics.state.status === 'error' ? (
        <div className="space-y-2">
          <FormError error={metrics.state.error} />
          <Button variant="outline" size="sm" onClick={metrics.reload}>
            {TEXT.retry}
          </Button>
        </div>
      ) : (
        <Skeleton lines={3} label={MONITORING_TEXT.signals.loading} />
      )}
      <div className="grid items-start gap-section lg:grid-cols-3">
        <Card>
          <CardHeader title={TEXT.tabs.health} />
          <CardBody className="space-y-2 text-sm">
            <p>{live ? TEXT.summary.dependencies(live.dependencies.filter((dependency) => !dependency.up).length, live.dependencies.length) : metrics.state.status === 'loading' ? TEXT.summary.dependenciesLoading : TEXT.summary.dependenciesUnknown}</p>
            <p>{TEXT.summary.jobs(data.jobs.filter((job) => jobStatus(job) === 'failing').length, data.jobs.length)}</p>
            <Link to={{ search: systemTabSearch('health') }} className="text-accent underline">{TEXT.summary.health}</Link>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={TEXT.tabs.maintenance} />
          <CardBody className="space-y-2 text-sm">
            <p>{data.maintenance.enabled ? TEXT.summary.maintenanceOn : TEXT.summary.maintenanceOff}</p>
            <Link to={{ search: systemTabSearch('maintenance') }} className="text-accent underline">{TEXT.summary.maintenance}</Link>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={TEXT.latestBackup} />
          <CardBody className="space-y-1 text-sm">
            {!data.backupsAvailable ? (
              <p className="text-fg-muted">{TEXT.backupsUnavailableShort}</p>
            ) : latestBackup ? (
              <>
                <p className="font-semibold break-all text-fg">{latestBackup.name}</p>
                <p className="text-fg-muted">
                  {new Date(latestBackup.createdAt).toLocaleString()} · {formatBytes(latestBackup.sizeBytes)}
                </p>
              </>
            ) : (
              <p className="text-fg-muted">{TEXT.noBackup}</p>
            )}
            <Link to={{ search: systemTabSearch('backups') }} className="inline-block text-accent underline">{TEXT.summary.backups}</Link>
          </CardBody>
        </Card>
      </div>
      <Card aria-labelledby="server-information-heading">
        <CardBody className="space-y-3">
          <h3 id="server-information-heading" className="text-section text-fg">{TEXT.cards.serverInformation}</h3>
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="min-w-0">
              <dt className="text-xs text-fg-muted">{TEXT.cards.version}</dt>
              <dd className="text-sm font-medium text-fg">{app.version}</dd>
              <dd className="text-xs text-fg-muted">{TEXT.cards.platform(app.platformVersion)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-fg-muted">{TEXT.cards.uptime}</dt>
              <dd className="text-sm font-medium text-fg tabular-nums">{formatDuration(app.uptimeSeconds)}</dd>
              <dd className="text-xs text-fg-muted">{TEXT.cards.started(new Date(app.startedAt).toLocaleString())}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-fg-muted">{TEXT.cards.environment}</dt>
              <dd className="text-sm font-medium text-fg">{app.environment}</dd>
              <dd className="text-xs text-fg-muted">{TEXT.cards.python(app.pythonVersion)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-fg-muted">{TEXT.cards.database}</dt>
              <dd><Badge dot tone={database.up ? 'success' : 'danger'}>{database.up ? TEXT.cards.up : TEXT.cards.down}</Badge></dd>
              <dd className="text-xs text-fg-muted">{TEXT.cards.latency(database.dialect, database.latencyMs)}</dd>
            </div>
          </dl>
          {data.modules.length > 0 && <p className="text-xs text-fg-muted">{TEXT.cards.modules(data.modules)}</p>}
        </CardBody>
      </Card>
    </div>
  )
}

type MetricsRemote = ReturnType<typeof useMetrics>

/** Status (read once per visit) plus live metrics (re-read every 15 s while visible). Refresh reloads both. */
export function OverviewTab() {
  const remote = useRemote(SYSTEM_STATUS_KEY, fetchSystemStatus)
  const metrics = useMetrics()
  const { reload: reloadStatus } = remote
  const { reload: reloadMetrics } = metrics
  const reload = useCallback(() => {
    reloadStatus()
    reloadMetrics()
  }, [reloadStatus, reloadMetrics])
  return <RemoteSection remote={{ ...remote, reload }}>{(data) => <Overview data={data} metrics={metrics} />}</RemoteSection>
}
