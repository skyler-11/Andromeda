import { api, unwrap, unwrapWithMessage } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

// "RequestItem", not "Request": the browser already has a global `Request` type.
export type RequestItem = components['schemas']['RequestOut']
export type RequestPage = components['schemas']['RequestPage']
export type NewRequest = components['schemas']['NewRequest']
export type RequestStatus = components['schemas']['RequestStatus']
export type RequestCategory = components['schemas']['RequestCategory']
/** `mine`: the caller's own requests; `all`: everyone's, for reviewers (403 otherwise). */
export type RequestScope = 'mine' | 'all'

export const REQUEST_STATUSES: readonly RequestStatus[] = ['pending', 'approved', 'rejected', 'cancelled']
export const REQUEST_CATEGORIES: readonly RequestCategory[] = ['equipment', 'access', 'training', 'other']
export const REQUESTS_PAGE_SIZE = 25

/** Input limits, the same as the backend's (`features/requests/constants.py`). */
export const REQUEST_LIMITS = { title: 200, details: 4000, note: 1000, search: 100, maxPage: 10_000 } as const
/** The backend's Excel import of requests (spreadsheet_import module). */
export const REQUEST_IMPORT_KEY = 'requests'

export type RequestListQuery = { scope: RequestScope; status?: RequestStatus; search: string; page: number }

/** A changed request and the server's message, shown as the success toast. */
export type SavedRequest = { request: RequestItem; message: string }

async function saved(call: Parameters<typeof unwrapWithMessage<RequestItem>>[0]): Promise<SavedRequest> {
  const { data, message } = await unwrapWithMessage(call)
  return { request: data, message }
}

const byId = (requestId: number) => ({ path: { request_id: requestId } })

export function listRequests({ scope, status, search, page }: RequestListQuery, signal: AbortSignal): Promise<RequestPage> {
  return unwrap(
    api.GET('/api/v1/requests', {
      params: { query: { scope, status, search: search || undefined, page, pageSize: REQUESTS_PAGE_SIZE } },
      signal,
    }),
  )
}

export function getRequest(requestId: number, signal: AbortSignal): Promise<RequestItem> {
  return unwrap(api.GET('/api/v1/requests/{request_id}', { params: byId(requestId), signal }))
}

export function createRequest(body: NewRequest): Promise<SavedRequest> {
  return saved(api.POST('/api/v1/requests', { body }))
}

export function cancelRequest(requestId: number): Promise<SavedRequest> {
  return saved(api.POST('/api/v1/requests/{request_id}/cancel', { params: byId(requestId) }))
}

export function approveRequest(requestId: number, note: string | null): Promise<SavedRequest> {
  return saved(api.POST('/api/v1/requests/{request_id}/approve', { params: byId(requestId), body: { note } }))
}

/** The server requires a note (400 `REQUEST_NOTE_REQUIRED` without one). */
export function rejectRequest(requestId: number, note: string): Promise<SavedRequest> {
  return saved(api.POST('/api/v1/requests/{request_id}/reject', { params: byId(requestId), body: { note } }))
}
