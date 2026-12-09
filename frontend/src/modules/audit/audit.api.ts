import { api, unwrap, unwrapWithMessage } from '@/platform/api/client'
import type { components, paths } from '@/platform/api/schema.gen'

export type AuditEvent = components['schemas']['AuditEventOut']
export type AuditEventPage = components['schemas']['AuditEventPage']
export type AuditOutcome = AuditEvent['outcome']

export const AUDIT_PAGE_SIZE = 25

export type AuditQuery = {
  page: number
  action?: string
  outcome?: AuditOutcome
  actor?: string
  /** Inclusive ISO-8601 start. */
  since?: string
  /** Exclusive ISO-8601 end. */
  until?: string
}

export function listAuditEvents(query: AuditQuery, signal: AbortSignal): Promise<AuditEventPage> {
  return unwrap(api.GET('/api/v1/audit/events', { params: { query: { ...query, pageSize: AUDIT_PAGE_SIZE } }, signal }))
}

export function listAuditActions(signal: AbortSignal): Promise<string[]> {
  return unwrap(api.GET('/api/v1/audit/actions', { signal }))
}

type ExportQuery = NonNullable<paths['/api/v1/audit/events/export']['get']['parameters']['query']>
export type AuditExportFormat = NonNullable<ExportQuery['format']>

const EXPORT_PATH = '/api/v1/audit/events/export'

/** Address of an audit export download (SUPER_ADMIN; at most 100,000 events), for a plain link. */
export function auditExportUrl(format: AuditExportFormat, range: { since?: string; until?: string } = {}): string {
  const query = new URLSearchParams({ format })
  if (range.since) query.set('since', range.since)
  if (range.until) query.set('until', range.until)
  return `${EXPORT_PATH}?${query}`
}

/** Events that occurred before `before`: one row is enough, the page's `total` is the count. */
export async function countAuditEventsBefore(before: string, signal: AbortSignal): Promise<number> {
  const page = await unwrap(api.GET('/api/v1/audit/events', { params: { query: { until: before, page: 1, pageSize: 1 } }, signal }))
  return page.total
}

/** 400 AUDIT_PURGE_NOT_CONFIRMED or AUDIT_PURGE_FUTURE; the purge records itself as `audit.purged`. */
export function purgeAuditEvents(before: string, confirm: string) {
  return unwrapWithMessage(api.POST('/api/v1/audit/events/purge', { body: { before, confirm } }))
}
