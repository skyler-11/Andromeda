import { api, unwrap, unwrapWithMessage } from '@/platform/api/client'
import type { components, paths } from '@/platform/api/schema.gen'

export type SystemStatus = components['schemas']['SystemStatus']
export type JobInfo = components['schemas']['JobInfo']
export type RouteMetric = components['schemas']['RouteMetric']
export type RecentError = components['schemas']['RecentError']
export type BackupItem = components['schemas']['BackupItem']
export type BackupList = components['schemas']['BackupList']
export type MaintenanceAdminInfo = components['schemas']['MaintenanceAdminInfo']
export type LogTail = components['schemas']['LogTail']
export type LogEntry = components['schemas']['LogEntry']

export type Metrics = components['schemas']['MetricsOut']
export type Signals = components['schemas']['SignalsOut']
export type TrafficPoint = components['schemas']['TrafficPointOut']
export type Runtime = components['schemas']['RuntimeOut']
export type RuntimePoint = components['schemas']['RuntimePointOut']
export type Dependency = components['schemas']['DependencyOut']
export type Vital = components['schemas']['VitalOut']
export type OpsAlert = components['schemas']['AlertOut']
export type AlertPage = components['schemas']['AlertPage']
export type LogFile = components['schemas']['LogFileOut']
export type LogFiles = components['schemas']['LogFiles']
export type LogPurgeResult = components['schemas']['LogPurgeResult']

type LogQuery = NonNullable<paths['/api/v1/admin/logs']['get']['parameters']['query']>
export type LogLevel = NonNullable<LogQuery['level']>
export type LogFilters = { level: LogLevel; search: string; requestId: string; limit: number }
type LogExportQuery = NonNullable<paths['/api/v1/admin/logs/export']['get']['parameters']['query']>
export type LogExportFormat = NonNullable<LogExportQuery['format']>
export type AlertStatusFilter = NonNullable<NonNullable<paths['/api/v1/admin/alerts']['get']['parameters']['query']>['status']>

export const ALERTS_PAGE_SIZE = 20
/** The typed confirmation every purge endpoint requires (CONTRACT.md §6.4 and §9). */
export const PURGE_CONFIRMATION = 'DELETE'

const LOG_EXPORT_PATH = '/api/v1/admin/logs/export'
const LOG_STREAM_PATH = '/api/v1/admin/logs/stream'

/** The end of the server log file, newest first; `available` is false without APP_LOG_DIR. */
export function fetchLogs(filters: LogFilters, signal: AbortSignal): Promise<LogTail> {
  const query: LogQuery = { level: filters.level, limit: filters.limit }
  if (filters.search) query.search = filters.search
  if (filters.requestId) query.requestId = filters.requestId
  return unwrap(api.GET('/api/v1/admin/logs', { params: { query }, signal }))
}

/** Process-local health: timings, errors and job status reset when the server restarts. */
export function fetchSystemStatus(signal: AbortSignal): Promise<SystemStatus> {
  return unwrap(api.GET('/api/v1/admin/system', { signal }))
}

export function setMaintenance(enabled: boolean, message: string | null) {
  return unwrapWithMessage(api.PUT('/api/v1/admin/maintenance', { body: { enabled, message } }))
}

export function fetchBackups(signal: AbortSignal): Promise<BackupList> {
  return unwrap(api.GET('/api/v1/admin/backups', { signal }))
}

/** 409 BACKUP_UNAVAILABLE unless the database is a SQLite file with backups enabled. */
export function createBackup() {
  return unwrapWithMessage(api.POST('/api/v1/admin/backups'))
}

/** Golden signals, traffic, runtime, dependency checks and Web Vitals (CONTRACT.md §6.5). */
export function fetchMetrics(signal: AbortSignal): Promise<Metrics> {
  return unwrap(api.GET('/api/v1/admin/metrics', { signal }))
}

/** Check every dependency now; rate limited (429). */
export function runHealthChecks(): Promise<Dependency[]> {
  return unwrap(api.POST('/api/v1/admin/metrics/health-checks'))
}

export function fetchAlerts(status: AlertStatusFilter, page: number, signal: AbortSignal): Promise<AlertPage> {
  return unwrap(api.GET('/api/v1/admin/alerts', { params: { query: { status, page, pageSize: ALERTS_PAGE_SIZE } }, signal }))
}

/** 404 ALERT_NOT_FOUND; acknowledging twice keeps the first acknowledgement. */
export function acknowledgeAlert(id: number) {
  return unwrapWithMessage(api.POST('/api/v1/admin/alerts/{alert_id}/acknowledge', { params: { path: { alert_id: id } } }))
}

/** The active and rotated log files, newest first; `available` is false without APP_LOG_DIR. */
export function fetchLogFiles(signal: AbortSignal): Promise<LogFiles> {
  return unwrap(api.GET('/api/v1/admin/logs/files', { signal }))
}

/** Deletes rotated files last written before `before`; never the active file. */
export function purgeLogs(before: string, confirm: string) {
  return unwrapWithMessage(api.POST('/api/v1/admin/logs/purge', { body: { before, confirm } }))
}

export type LogExport = { since?: string; until?: string; level: LogLevel; format: LogExportFormat }

/** Address of a log export download (a file, not an envelope), for a plain link with the session cookie. */
export function logExportUrl({ since, until, level, format }: LogExport): string {
  const query = new URLSearchParams({ level, format })
  if (since) query.set('since', since)
  if (until) query.set('until', until)
  return `${LOG_EXPORT_PATH}?${query}`
}

/** Address of the live log (Server-Sent Events), opened with EventSource and the session cookie. */
export function logStreamUrl(level: LogLevel): string {
  return `${LOG_STREAM_PATH}?${new URLSearchParams({ level })}`
}
