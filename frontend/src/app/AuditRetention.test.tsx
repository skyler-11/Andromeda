import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { envelope, errorResponse, metaEnvelope, stubApi, testUser } from '@/test/api'
import { queriesFor } from '@/test/render'

import { App } from './App'

const DAY = 24 * 3600 * 1000
function dateValue(days: number): string {
  const date = new Date(Date.now() - days * DAY)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const PURGE = '/api/v1/audit/events/purge'

// The real catalog and app: System health → Retention shows the audit panel only with the module on.
function renderRetention(modules: string[], routes: Parameters<typeof stubApi>[0] = {}) {
  window.history.pushState({}, '', '/admin/system?tab=retention')
  const fetchMock = stubApi({
    '/api/v1/meta': { body: metaEnvelope(modules) },
    '/api/v1/auth/me': envelope(testUser({ role: 'SUPER_ADMIN' })),
    '/api/v1/admin/logs/files': envelope({ available: false, files: [] }),
    '/api/v1/audit/events': envelope({ items: [], page: 1, pageSize: 1, total: 1234, totalPages: 1234 }),
    ...routes,
  })
  render(<App />)
  return fetchMock
}

describe('audit retention in System health', () => {
  it('is absent while the module is off', async () => {
    renderRetention([])
    expect(await screen.findByText('Logs are not written to a file')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Delete old audit events' })).not.toBeInTheDocument()
  })

  it('counts, offers exports up to the cut-off and purges after DELETE', async () => {
    const clicks: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.href)
    })
    let body: unknown
    const fetchMock = renderRetention(['audit'], {
      [PURGE]: async (request) => {
        body = await request.json()
        return envelope({ deleted: 1234 }, 'Audit events deleted')
      },
    })
    const flow = await screen.findByRole('region', { name: 'Delete old audit events' })
    await userEvent.type(within(flow).getByLabelText('Delete everything before'), dateValue(90))
    await userEvent.click(within(flow).getByRole('button', { name: 'Review' }))

    expect(await within(flow).findByText('1,234 events will be deleted.')).toBeInTheDocument()
    const until = queriesFor(fetchMock, '/api/v1/audit/events').at(-1)?.get('until')
    expect(until).toMatch(/Z$/)

    await userEvent.click(within(flow).getByRole('button', { name: 'Export Excel' }))
    await waitFor(() => expect(clicks).toHaveLength(1))
    const url = new URL(clicks[0] ?? '')
    expect(url.pathname).toBe('/api/v1/audit/events/export')
    expect(Object.fromEntries(url.searchParams)).toEqual({ format: 'xlsx', until })

    await userEvent.click(within(flow).getByRole('button', { name: 'Continue' }))
    const remove = within(flow).getByRole('button', { name: 'Delete' })
    expect(remove).toBeDisabled()
    await userEvent.type(within(flow).getByLabelText('Type DELETE to confirm'), 'DELETE')
    await userEvent.click(remove)
    expect(await within(flow).findByRole('status')).toHaveTextContent('Deleted 1,234 events.')
    expect(body).toEqual({ before: until, confirm: 'DELETE' })
  })

  it('shows the server refusing a cut-off in the future', async () => {
    renderRetention(['audit'], { [PURGE]: errorResponse(400, 'AUDIT_PURGE_FUTURE', 'The cut-off cannot be in the future.') })
    const flow = await screen.findByRole('region', { name: 'Delete old audit events' })
    await userEvent.type(within(flow).getByLabelText('Delete everything before'), dateValue(0))
    await userEvent.click(within(flow).getByRole('button', { name: 'Review' }))
    await userEvent.click(await within(flow).findByRole('button', { name: 'Continue' }))
    await userEvent.type(within(flow).getByLabelText('Type DELETE to confirm'), 'DELETE')
    await userEvent.click(within(flow).getByRole('button', { name: 'Delete' }))
    expect(await within(flow).findByRole('alert')).toHaveTextContent('The cut-off cannot be in the future.')
  })

  it('does not continue when no events are old enough', async () => {
    renderRetention(['audit'], { '/api/v1/audit/events': envelope({ items: [], page: 1, pageSize: 1, total: 0, totalPages: 0 }) })
    const flow = await screen.findByRole('region', { name: 'Delete old audit events' })
    await userEvent.type(within(flow).getByLabelText('Delete everything before'), dateValue(400))
    await userEvent.click(within(flow).getByRole('button', { name: 'Review' }))
    expect(await within(flow).findByText(/No audit events occurred before the cut-off/)).toBeInTheDocument()
    expect(within(flow).getByRole('button', { name: 'Continue' })).toBeDisabled()
  })
})
