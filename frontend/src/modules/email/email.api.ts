import { api, expectOk, unwrap } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type OutboxItem = components['schemas']['OutboxItem']
export type OutboxPage = components['schemas']['OutboxPage']
export type OutboxStatus = OutboxItem['status']

export const OUTBOX_PAGE_SIZE = 25

export function listOutbox(page: number, status: OutboxStatus | undefined, signal: AbortSignal): Promise<OutboxPage> {
  return unwrap(api.GET('/api/v1/email/outbox', { params: { query: { page, pageSize: OUTBOX_PAGE_SIZE, status } }, signal }))
}

/** Queues a test message; the server answers 202 before anything is delivered. */
export function sendTestEmail(to: string): Promise<void> {
  return expectOk(api.POST('/api/v1/email/test', { body: { to } }))
}

export function retryEmail(emailId: number): Promise<OutboxItem> {
  return unwrap(api.POST('/api/v1/email/outbox/{email_id}/retry', { params: { path: { email_id: emailId } } }))
}
