import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { envelope, errorResponse, stubApi } from '@/test/api'
import { queriesFor, renderPage } from '@/test/render'

import type { AuditEvent } from './audit.api'
import { AuditLogPage } from './AuditLog.view'

const EVENTS_PATH = '/api/v1/audit/events'

const loginEvent: AuditEvent = {
  id: 7,
  occurredAt: '2026-03-01T02:30:00Z',
  action: 'auth.login',
  outcome: 'failure',
  actorId: null,
  actorUsername: 'alice',
  targetType: 'user',
  targetId: '1',
  requestId: 'req-123',
  clientIp: '10.0.0.5',
  details: { reason: 'invalid_password', attempts: 3 },
}

function eventPage(items: AuditEvent[], page = 1, total = items.length, totalPages = total ? 1 : 0) {
  return envelope({ items, page, pageSize: 25, total, totalPages })
}

function stubAudit(events: Parameters<typeof stubApi>[0][string] = eventPage([loginEvent])) {
  return stubApi({
    '/api/v1/audit/actions': envelope(['auth.login', 'users.create']),
    [EVENTS_PATH]: events,
  })
}

// A fixed zone makes the local-day to UTC conversion of the date filters checkable.
const originalZone = process.env.TZ
beforeAll(() => {
  process.env.TZ = 'Asia/Singapore'
})
afterAll(() => {
  process.env.TZ = originalZone
})

describe('Audit log page', () => {
  it('marks previous rows busy and pauses paging until filtered events arrive', async () => {
    let finish!: () => void
    const pending = new Promise<void>((resolve) => { finish = resolve })
    stubAudit(async (request) => {
      if (!new URL(request.url).searchParams.has('outcome')) return eventPage([loginEvent], 1, 30, 2)
      await pending
      return eventPage([{ ...loginEvent, action: 'users.create', outcome: 'success' }])
    })
    renderPage(<AuditLogPage />)
    await screen.findByRole('row', { name: /auth\.login/ })
    await userEvent.selectOptions(screen.getByLabelText('Outcome'), 'success')
    expect(await screen.findByText('Updating results…')).toBeVisible()
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    finish()
    await screen.findByRole('row', { name: /users\.create/ })
    expect(screen.queryByText('Updating results…')).not.toBeInTheDocument()
  })

  it('lists events with outcome, actor, target and client IP', async () => {
    stubAudit()
    renderPage(<AuditLogPage />)

    const row = await screen.findByRole('row', { name: /auth\.login/ })
    expect(row).toHaveTextContent('Failure')
    expect(row).toHaveTextContent('alice')
    expect(row).toHaveTextContent('user#1')
    expect(row).toHaveTextContent('10.0.0.5')
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toHaveTextContent('Page 1 of 1 - 1 event')
  })

  it('sends each filter to the API, converting dates to local-day boundaries, and paginates', async () => {
    const fetchMock = stubAudit((request) => {
      const page = Number(new URL(request.url).searchParams.get('page'))
      return eventPage([{ ...loginEvent, id: page }], page, 30, 2)
    })
    renderPage(<AuditLogPage />)
    await screen.findByRole('row', { name: /auth\.login/ })
    await screen.findByRole('option', { name: 'users.create' })

    await userEvent.selectOptions(screen.getByLabelText('Action'), 'auth.login')
    await userEvent.selectOptions(screen.getByLabelText('Outcome'), 'failure')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Actor' }), 'ali')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-03-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-03-01' } })

    await waitFor(() => {
      const last = queriesFor(fetchMock, EVENTS_PATH).at(-1)
      expect(Object.fromEntries(last ?? [])).toEqual({
        page: '1',
        pageSize: '25',
        action: 'auth.login',
        outcome: 'failure',
        actor: 'ali',
        since: '2026-02-28T16:00:00.000Z',
        until: '2026-03-01T16:00:00.000Z',
      })
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Next' }))
    await waitFor(() => expect(queriesFor(fetchMock, EVENTS_PATH).at(-1)?.get('page')).toBe('2'))
    expect(queriesFor(fetchMock, EVENTS_PATH).at(-1)?.get('action')).toBe('auth.login')
    expect(await screen.findByText('Page 2 of 2 - 30 events')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(Object.fromEntries(queriesFor(fetchMock, EVENTS_PATH).at(-1) ?? [])).toEqual({ page: '1', pageSize: '25' }))
    expect(screen.getByRole('searchbox', { name: 'Actor' })).toHaveValue('')
  })

  it('shows an invalid date range on the date fields instead of a page error', async () => {
    stubAudit((request) =>
      new URL(request.url).searchParams.has('until')
        ? errorResponse(400, 'AUDIT_INVALID_RANGE', "'since' must be earlier than 'until'")
        : eventPage([loginEvent]),
    )
    renderPage(<AuditLogPage />)
    await screen.findByRole('row', { name: /auth\.login/ })

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-03-05' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-03-01' } })

    const to = screen.getByLabelText('To')
    await waitFor(() => expect(to).toHaveAttribute('aria-invalid', 'true'))
    expect(to).toHaveAccessibleDescription('The start date must be on or before the end date.')
    expect(screen.getByLabelText('From')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the empty state and a retryable load error', async () => {
    let attempts = 0
    stubAudit(() => (++attempts === 1 ? errorResponse(503, 'NOT_READY', 'Service is not ready') : eventPage([])))
    renderPage(<AuditLogPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Service is not ready')
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('No events match these filters.')).toBeInTheDocument()
  })

  it('opens details with key/value pairs and copies the request ID', async () => {
    const user = userEvent.setup()
    stubAudit()
    renderPage(<AuditLogPage />)

    await user.click(await screen.findByRole('button', { name: 'Details for event 7' }))
    const dialog = await screen.findByRole('dialog', { name: 'Event 7' })
    expect(within(dialog).getByText('reason').nextElementSibling).toHaveTextContent('invalid_password')
    expect(within(dialog).getByText('attempts').nextElementSibling).toHaveTextContent('3')
    expect(within(dialog).getByText('req-123')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Copy request ID' }))
    expect(await navigator.clipboard.readText()).toBe('req-123')
    expect(await screen.findByText('Request ID copied.')).toBeInTheDocument()
  })
})
