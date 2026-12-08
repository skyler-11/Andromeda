import { api, unwrap } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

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
