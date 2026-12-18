import { useCallback } from 'react'

import { Badge, DataTable, Tooltip, type Column, type Tint } from '@/platform/ui'

import { MaintenancePanel } from './MaintenancePanel.view'
import { RemoteSection } from './RemoteSection.view'
import { DependenciesCard } from './Signals.view'
import { fetchSystemStatus, type JobInfo } from './system.api'
import { formatDuration, jobStatus, type JobStatus } from './system.format'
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
      return <Badge dot tone={STATUS_TINTS[status]}>{TEXT.jobs.status[status]}</Badge>
    },
  },
  { key: 'every', header: TEXT.jobs.columns.every, className: 'whitespace-nowrap max-sm:hidden', cell: (job) => formatDuration(job.intervalSeconds) },
  { key: 'lastSuccess', header: TEXT.jobs.columns.lastSuccess, className: 'whitespace-nowrap max-md:hidden', cell: (job) => when(job.lastSuccessAt) },
  { key: 'failures', header: TEXT.jobs.columns.failures, className: 'max-sm:hidden tabular-nums', cell: (job) => `${job.failures} / ${job.runs}` },
  {
    key: 'lastError',
    header: TEXT.jobs.columns.lastError,
    className: 'max-sm:hidden',
    cell: (job) => job.lastError ? (
      <Tooltip content={when(job.lastFailureAt)}>
        <code tabIndex={0} className="rounded text-danger-soft-fg">{job.lastError}</code>
      </Tooltip>
    ) : '-',
  },
]

export function HealthTab() {
  const status = useRemote(SYSTEM_STATUS_KEY, fetchSystemStatus)
  const metrics = useMetrics()
  const { reload: reloadStatus } = status
  const { reload: reloadMetrics } = metrics
  const reload = useCallback(() => {
    reloadStatus()
    reloadMetrics()
  }, [reloadStatus, reloadMetrics])

  return (
    <div className="space-y-section">
      <RemoteSection remote={{ ...metrics, reload, refreshing: metrics.refreshing || status.refreshing }}>
        {(data) => <DependenciesCard dependencies={data.dependencies} />}
      </RemoteSection>
      <RemoteSection remote={status} showToolbar={false}>
        {(data) => (
          <section aria-labelledby="jobs-heading" className="space-y-3">
            <h3 id="jobs-heading" className="text-section text-fg">{TEXT.jobs.title}</h3>
            <DataTable caption={TEXT.jobs.caption} columns={JOB_COLUMNS} rows={data.jobs} rowKey={(job) => job.name} empty={TEXT.jobs.empty} />
          </section>
        )}
      </RemoteSection>
    </div>
  )
}

export function MaintenanceTab() {
  const remote = useRemote(SYSTEM_STATUS_KEY, fetchSystemStatus)
  return <RemoteSection remote={remote}>{(data) => <MaintenancePanel initial={data.maintenance} />}</RemoteSection>
}
