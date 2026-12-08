import {
  CircleStackIcon,
  ClockIcon,
  CpuChipIcon,
  ServerStackIcon,
} from '@heroicons/react/24/outline'
import type { ReactNode } from 'react'

import { Badge, Card, CardBody, CardHeader, DataTable, IconTile, Tooltip, type Column, type Tint } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import { MaintenancePanel } from './MaintenancePanel.view'
import { RemoteSection } from './RemoteSection.view'
import { fetchSystemStatus, type JobInfo, type SystemStatus } from './system.api'
import { formatBytes, formatDuration, jobStatus, type JobStatus } from './system.format'
import { SYSTEM_STATUS_KEY, useRemote } from './system.hook'
import { SYSTEM_TEXT as TEXT } from './system.messages'

const STATUS_TINTS: Record<JobStatus, Tint> = { ok: 'success', failing: 'danger', running: 'info', notRun: 'neutral' }

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : TEXT.jobs.never)

const JOB_COLUMNS: Column<JobInfo>[] = [
  { key: 'name', header: TEXT.jobs.columns.name, rowHeader: true, cell: (job) => <code>{job.name}</code> },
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
  { key: 'every', header: TEXT.jobs.columns.every, className: 'whitespace-nowrap', cell: (job) => formatDuration(job.intervalSeconds) },
  { key: 'lastSuccess', header: TEXT.jobs.columns.lastSuccess, className: 'whitespace-nowrap', cell: (job) => when(job.lastSuccessAt) },
  { key: 'failures', header: TEXT.jobs.columns.failures, cell: (job) => `${job.failures} / ${job.runs}` },
  {
    key: 'lastError',
    header: TEXT.jobs.columns.lastError,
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

function StatCard({ icon, tint, label, value, detail }: { icon: IconComponent; tint: Tint; label: string; value: ReactNode; detail: ReactNode }) {
  return (
    <Card className="flex items-start gap-4 p-5">
      <IconTile icon={icon} tint={tint} />
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium text-fg-muted">{label}</p>
        <div className="text-xl font-bold tracking-tight text-fg">{value}</div>
        <p className="text-sm text-fg-muted">{detail}</p>
      </div>
    </Card>
  )
}

function Overview({ data }: { data: SystemStatus }) {
  const { app, database, latestBackup } = data
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={ServerStackIcon} tint="primary" label={TEXT.cards.version} value={app.version} detail={TEXT.cards.platform(app.platformVersion)} />
        <StatCard
          icon={ClockIcon}
          tint="secondary"
          label={TEXT.cards.uptime}
          value={formatDuration(app.uptimeSeconds)}
          detail={TEXT.cards.started(new Date(app.startedAt).toLocaleString())}
        />
        <StatCard icon={CpuChipIcon} tint="info" label={TEXT.cards.environment} value={app.environment} detail={TEXT.cards.python(app.pythonVersion)} />
        <StatCard
          icon={CircleStackIcon}
          tint={database.up ? 'success' : 'danger'}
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
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <MaintenancePanel initial={data.maintenance} />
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
      </div>
      <section aria-labelledby="jobs-heading" className="space-y-3">
        <h2 id="jobs-heading" className="text-lg font-semibold tracking-tight">
          {TEXT.jobs.title}
        </h2>
        <DataTable caption={TEXT.jobs.caption} columns={JOB_COLUMNS} rows={data.jobs} rowKey={(job) => job.name} empty={TEXT.jobs.empty} />
      </section>
    </div>
  )
}

export function OverviewTab() {
  const remote = useRemote(SYSTEM_STATUS_KEY, fetchSystemStatus)
  return <RemoteSection remote={remote}>{(data) => <Overview data={data} />}</RemoteSection>
}
