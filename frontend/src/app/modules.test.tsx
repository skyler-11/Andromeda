import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { Role } from '@/platform/auth/auth.api'
import { envelope, metaEnvelope, stubApi, testUser } from '@/test/api'

import { App } from './App'

const emptyPage = envelope({ items: [], page: 1, pageSize: 25, total: 0, totalPages: 0 })

// Uses the real MODULE_CATALOG: what the template ships is what is tested.
function renderApp(modules: string[], role: Role, path = '/') {
  window.history.pushState({}, '', path)
  const fetchMock = stubApi({
    '/api/v1/meta': { body: metaEnvelope(modules) },
    '/api/v1/auth/me': envelope(testUser({ role })),
    '/api/v1/audit/actions': envelope([]),
    '/api/v1/audit/events': emptyPage,
    '/api/v1/email/outbox': emptyPage,
  })
  render(<App />)
  return fetchMock
}

const requested = (fetchMock: ReturnType<typeof stubApi>, prefix: string) =>
  fetchMock.mock.calls.some(([request]) => new URL(request.url).pathname.startsWith(prefix))

describe('optional module UI', () => {
  it('hides modules the backend does not enable, even from administrators', async () => {
    renderApp([], 'SUPER_ADMIN', '/admin/audit')

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Audit log' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Email' })).not.toBeInTheDocument()
  })

  it('shows enabled modules to administrators in the Control Center', async () => {
    renderApp(['audit', 'email'], 'ADMIN')

    const admin = await screen.findByRole('list', { name: 'Administration' })
    await userEvent.click(within(admin).getByRole('link', { name: 'Control Center' }))
    const sections = await screen.findByRole('navigation', { name: 'Control Center sections' })
    expect(within(sections).getByRole('link', { name: 'Audit log' })).toHaveAttribute('href', '/admin/audit')
    expect(within(sections).getByRole('link', { name: 'Email' })).toHaveAttribute('href', '/admin/email')

    await userEvent.click(within(sections).getByRole('link', { name: 'Audit log' }))
    expect(await screen.findByRole('heading', { name: 'Audit log' })).toBeInTheDocument()
    await userEvent.click(within(sections).getByRole('link', { name: 'Email' }))
    expect(await screen.findByRole('heading', { name: 'Email' })).toBeInTheDocument()
  })

  it.each(['/admin/audit', '/admin/email'])('gives a USER no entry and the 403 page at %s', async (path) => {
    const fetchMock = renderApp(['audit', 'email'], 'USER', path)

    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Audit log' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Email' })).not.toBeInTheDocument()
    expect(requested(fetchMock, '/api/v1/audit')).toBe(false)
    expect(requested(fetchMock, '/api/v1/email')).toBe(false)
  })
})
