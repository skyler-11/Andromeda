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

type LogQuery = NonNullable<paths['/api/v1/admin/logs']['get']['parameters']['query']>
export type LogLevel = NonNullable<LogQuery['level']>
export type LogFilters = { level: LogLevel; search: string; requestId: string; limit: number }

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
