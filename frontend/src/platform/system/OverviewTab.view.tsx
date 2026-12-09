import {
  CircleStackIcon,
  ClockIcon,
  CpuChipIcon,
  ServerStackIcon,
} from '@heroicons/react/24/outline'
import { useCallback, type ReactNode } from 'react'

import { FormError } from '@/platform/auth/form.view'
import { Badge, Button, Card, CardBody, CardHeader, DataTable, Skeleton, Tooltip, type Column, type Tint } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import { MaintenancePanel } from './MaintenancePanel.view'
import { MONITORING_TEXT } from './monitoring.messages'
import { RemoteSection } from './RemoteSection.view'
import { DependenciesCard, OpenAlertsBanner, SignalCards } from './Signals.view'
import { fetchSystemStatus, type JobInfo, type SystemStatus } from './system.api'
import { formatBytes, formatDuration, jobStatus, type JobStatus } from './system.format'
import { SYSTEM_STATUS_KEY, useMetrics, useRemote } from './system.hook'
import { SYSTEM_TEXT as TEXT } from './system.messages'

const STATUS_TINTS: Record<JobStatus, Tint> = { ok: 'success', failing: 'danger', running: 'info', notRun: 'neutral' }

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : TEXT.jobs.never)

const JOB_COLUMNS: Column<JobInfo>[] = [
  { key: 'name', header: TEXT.jobs.columns.name, rowHeader: true, cell: (job) => <code className="text-xs">{job.name}</code> },
  {
    key: 'status',
    header: TEXT.jobs.columns.status,
    cell: (job) => {
      const status = jobStatus(job)
      return (
        <Badge dot tone={STATUS_TINTS[status]}>
          {TEXT.jobs.status[status]}
        </Badge>
      )
    },
  },
  { key: 'every', header: TEXT.jobs.columns.every, className: 'whitespace-nowrap max-sm:hidden', cell: (job) => formatDuration(job.intervalSeconds) },
  { key: 'lastSuccess', header: TEXT.jobs.columns.lastSuccess, className: 'whitespace-nowrap max-md:hidden', cell: (job) => when(job.lastSuccessAt) },
  { key: 'failures', header: TEXT.jobs.columns.failures, className: 'max-sm:hidden tabular-nums', cell: (job) => `${job.failures} / ${job.runs}` },
  {
    key: 'lastError',
    header: TEXT.jobs.columns.lastError,
    className: 'max-sm:hidden',
    cell: (job) =>
      job.lastError ? (
        <Tooltip content={when(job.lastFailureAt)}>
          <code tabIndex={0} className="rounded text-danger-soft-fg">
            {job.lastError}
          </code>
        </Tooltip>
      ) : (
        '-'
      ),
  },
]

function StatCard({ icon: Icon, label, value, detail }: { icon: IconComponent; label: string; value: ReactNode; detail: ReactNode }) {
  return (
    <Card className="space-y-3 p-card">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-fg-muted">{label}</p>
        <Icon aria-hidden="true" className="size-5 shrink-0 text-fg-muted" />
      </div>
      <div className="font-display text-2xl font-bold text-fg tabular-nums">{value}</div>
      <p className="text-xs text-fg-muted">{detail}</p>
    </Card>
  )
}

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
      <div className="grid gap-item sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={ServerStackIcon} label={TEXT.cards.version} value={app.version} detail={TEXT.cards.platform(app.platformVersion)} />
        <StatCard
          icon={ClockIcon}
          label={TEXT.cards.uptime}
          value={formatDuration(app.uptimeSeconds)}
          detail={TEXT.cards.started(new Date(app.startedAt).toLocaleString())}
        />
        <StatCard icon={CpuChipIcon} label={TEXT.cards.environment} value={app.environment} detail={TEXT.cards.python(app.pythonVersion)} />
        <StatCard
          icon={CircleStackIcon}
          label={TEXT.cards.database}
          value={
            <Badge dot tone={database.up ? 'success' : 'danger'} className="text-sm">
              {database.up ? TEXT.cards.up : TEXT.cards.down}
            </Badge>
          }
          detail={TEXT.cards.latency(database.dialect, database.latencyMs)}
        />
      </div>
      <p className="text-sm text-fg-muted">{TEXT.cards.modules(data.modules)}</p>
      <div className="grid items-start gap-section xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <MaintenancePanel initial={data.maintenance} />
        <div className="space-y-section">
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
            </CardBody>
          </Card>
          {live && <DependenciesCard dependencies={live.dependencies} />}
        </div>
      </div>
      <section aria-labelledby="jobs-heading" className="space-y-3">
        <h2 id="jobs-heading" className="text-section text-fg">
          {TEXT.jobs.title}
        </h2>
        <DataTable caption={TEXT.jobs.caption} columns={JOB_COLUMNS} rows={data.jobs} rowKey={(job) => job.name} empty={TEXT.jobs.empty} />
      </section>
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
