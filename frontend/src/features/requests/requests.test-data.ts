import type { RequestItem } from './requests.api'

/** Test data. `testUser()` (Alice, id 1) is the requester unless overridden. */
export function requestItem(overrides: Partial<RequestItem> = {}): RequestItem {
  return {
    id: 7,
    title: 'New laptop',
    details: 'The battery no longer holds a charge.',
    category: 'equipment',
    status: 'pending',
    requester: { id: 1, username: 'alice', displayName: 'Alice Doe' },
    decidedBy: null,
    decisionNote: null,
    createdAt: '2026-03-01T09:00:00Z',
    updatedAt: '2026-03-01T09:00:00Z',
    decidedAt: null,
    canCancel: true,
    canDecide: false,
    ...overrides,
  }
}

/** Bob's pending request, as a reviewer sees it. */
export const BOBS_REQUEST = requestItem({
  id: 8,
  title: 'Database access',
  category: 'access',
  requester: { id: 2, username: 'bob', displayName: 'Bob Roe' },
  canCancel: false,
  canDecide: true,
})

export function requestPage(items: RequestItem[], { page = 1, totalPages = items.length ? 1 : 0, total = items.length } = {}) {
  return { body: { status: 'success', code: 200, message: 'Requests', data: { items, page, pageSize: 25, total, totalPages } } }
}

/** A success envelope carrying the server's message, as the action endpoints answer. */
export function saved(item: RequestItem, message: string, status = 200) {
  return { status, body: { status: 'success', code: status, message, data: item } }
}
