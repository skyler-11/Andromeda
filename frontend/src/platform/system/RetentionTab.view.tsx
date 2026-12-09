import { useQueryClient } from '@tanstack/react-query'
import { Suspense, useEffect, type ComponentType } from 'react'

import { Alert, Badge, DataTable, Skeleton, type Column } from '@/platform/ui'

import { LOG_TOOLS_TEXT } from './monitoring.messages'
import { PurgeFlow, type PurgeExport, type PurgeReviewProps } from './PurgeFlow.view'
import { RemoteSection } from './RemoteSection.view'
import { fetchLogFiles, logExportUrl, purgeLogs, type LogFile } from './system.api'
import { formatBytes } from './system.format'
import { LOG_FILES_KEY, useRemote } from './system.hook'
import { SYSTEM_TEXT } from './system.messages'

const TEXT = LOG_TOOLS_TEXT.retention

const COLUMNS: Column<LogFile>[] = [
  {
    key: 'name',
    header: TEXT.columns.name,
    rowHeader: true,
    cell: (file) => (
      <span className="flex flex-wrap items-center gap-2">
        <code className="text-sm whitespace-nowrap">{file.name}</code>
        {file.active && (
          <Badge dot tone="success">
            {TEXT.active}
          </Badge>
        )}
      </span>
    ),
  },
  { key: 'size', header: TEXT.columns.size, className: 'text-right tabular-nums whitespace-nowrap', cell: (file) => formatBytes(file.sizeBytes) },
  {
    key: 'modified',
    header: TEXT.columns.modified,
    className: 'whitespace-nowrap',
    cell: (file) => <time dateTime={file.modifiedAt}>{new Date(file.modifiedAt).toLocaleString()}</time>,
  },
]

/** The files the server would delete: rotated ones last written before the cut-off, never the active one. */
function filesToPurge(files: readonly LogFile[], before: string): LogFile[] {
  const cutoff = Date.parse(before)
  return files.filter((file) => !file.active && Date.parse(file.modifiedAt) < cutoff)
}

function LogsReview({ before, onReady }: PurgeReviewProps) {
  const remote = useRemote(LOG_FILES_KEY, fetchLogFiles)
  const files = remote.state.status === 'ready' ? filesToPurge(remote.state.data.files, before) : undefined
  const count = files?.length ?? 0
  useEffect(() => onReady(count > 0), [count, onReady])
  if (!files) return null
  if (files.length === 0) return <Alert tone="info">{TEXT.logsNothing}</Alert>
  const size = formatBytes(files.reduce((sum, file) => sum + file.sizeBytes, 0))
  return (
    <div className="space-y-2 text-sm">
      <p className="font-medium text-fg">{TEXT.logsReview(files.length, size)}</p>
      <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-border bg-inset p-3 font-mono text-code text-fg">
        {files.map((file) => (
          <li key={file.name}>{file.name}</li>
        ))}
      </ul>
    </div>
  )
}

const logExports = (before: string): PurgeExport[] => [
  { label: TEXT.logsExport('CSV'), url: logExportUrl({ until: before, level: 'debug', format: 'csv' }) },
  { label: TEXT.logsExport('JSON Lines'), url: logExportUrl({ until: before, level: 'debug', format: 'jsonl' }) },
]

/** A module's retention panel, registered through `FrontendModule.retention`. */
export type RetentionPanel = { name: string; Panel: ComponentType }

/** System health → Retention: log files and their cleanup, then each enabled module's own panel. */
export function RetentionTab({ panels }: { panels: readonly RetentionPanel[] }) {
  const remote = useRemote(LOG_FILES_KEY, fetchLogFiles)
  const queryClient = useQueryClient()

  async function purge(before: string, confirm: string) {
    const { data } = await purgeLogs(before, confirm)
    await queryClient.invalidateQueries({ queryKey: LOG_FILES_KEY })
    return TEXT.logsResult(data.deleted.length, formatBytes(data.freedBytes))
  }

  const logsFlow = <PurgeFlow title={TEXT.logsPurgeTitle} description={TEXT.logsPurgeDescription} review={LogsReview} exports={logExports} purge={purge} />
  const files = remote.state.status === 'ready' ? remote.state.data : undefined

  return (
    <div className="space-y-section">
      <RemoteSection remote={remote}>
        {(data) =>
          !data.available ? (
            <Alert tone="info" title={TEXT.unavailableTitle}>
              {TEXT.unavailable}
            </Alert>
          ) : (
            <section aria-labelledby="log-files-heading" className="space-y-3">
              <div className="space-y-1">
                <h2 id="log-files-heading" className="text-section text-fg">
                  {TEXT.filesTitle}
                </h2>
                <p className="text-sm text-fg-muted">{TEXT.filesDescription}</p>
              </div>
              <DataTable caption={TEXT.filesCaption} columns={COLUMNS} rows={data.files} rowKey={(file) => file.name} />
              <p className="text-xs text-fg-muted tabular-nums">
                {TEXT.total(data.files.length, formatBytes(data.files.reduce((sum, file) => sum + file.sizeBytes, 0)))}
              </p>
            </section>
          )
        }
      </RemoteSection>
      {(files?.available || panels.length > 0) && (
        <div className="grid items-start gap-section xl:grid-cols-2">
          {files?.available && logsFlow}
          {panels.map(({ name, Panel }) => (
            <Suspense key={name} fallback={<Skeleton lines={4} label={SYSTEM_TEXT.loading} />}>
              <Panel />
            </Suspense>
          ))}
        </div>
      )}
    </div>
  )
}
