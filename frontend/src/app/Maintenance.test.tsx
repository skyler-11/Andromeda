import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/platform/api/client'
import { RECONNECT_POLL_MS } from '@/platform/connection/connection.hook'
import { MAINTENANCE_POLL_MS } from '@/platform/maintenance/maintenance.hook'
import { StartupError } from '@/platform/pages/pages.view'
import { UiProvider } from '@/platform/ui'
import { findSignedOutHome } from '@/test/account'
import { envelope, errorResponse, HOME_HEADING, metaEnvelope, stubApi, testUser } from '@/test/api'

import { App } from './App'

type Maintenance = { enabled: boolean; message: string | null; since: string | null }

const ON: Maintenance = { enabled: true, message: 'Upgrading the database, back at 18:00', since: '2026-03-01T17:00:00Z' }
const OFF: Maintenance = { enabled: false, message: null, since: null }
const MAINTENANCE_503 = errorResponse(503, 'MAINTENANCE', 'Upgrading the database, back at 18:00')
const dashboard = envelope({ cards: [] })

type Route = Parameters<typeof stubApi>[0][string]

function openApp(path: string, routes: Record<string, Route>) {
  window.history.pushState({}, '', path)
  const fetchMock = stubApi({ '/api/v1/dashboard': dashboard, ...routes })
  render(<App />)
  return fetchMock
}

const metaCalls = (fetchMock: ReturnType<typeof stubApi>) =>
  fetchMock.mock.calls.filter(([request]) => new URL(request.url).pathname === '/api/v1/meta').length

afterEach(() => {
  vi.useRealTimers()
  document.cookie = 'test_csrf=; Max-Age=0; Path=/'
})

describe('maintenance mode', () => {
  it('shows users the maintenance page with the message, and lets them back in when it ends', async () => {
    let maintenance = ON
    openApp('/', {
      '/api/v1/meta': () => ({ body: metaEnvelope([], { maintenance }) }),
      '/api/v1/auth/me': envelope(testUser({ role: 'USER' })),
    })

    expect(await screen.findByRole('heading', { name: 'Down for maintenance' })).toBeInTheDocument()
    expect(screen.getByText('Upgrading the database, back at 18:00')).toBeInTheDocument()
    expect(screen.getByText(/^Since /)).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(screen.getByRole('heading', { name: 'Down for maintenance' })).toBeInTheDocument()

    maintenance = OFF
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
  })

  it('re-checks every 30 seconds while maintenance is on', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let maintenance = ON
    const fetchMock = openApp('/', {
      '/api/v1/meta': () => ({ body: metaEnvelope([], { maintenance }) }),
      '/api/v1/auth/me': envelope(testUser({ role: 'USER' })),
    })
    await screen.findByRole('heading', { name: 'Down for maintenance' })
    const before = metaCalls(fetchMock)

    maintenance = OFF
    await act(() => vi.advanceTimersByTimeAsync(MAINTENANCE_POLL_MS))
    expect(metaCalls(fetchMock)).toBe(before + 1)
    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()

    // Polling stops once maintenance is over.
    await act(() => vi.advanceTimersByTimeAsync(MAINTENANCE_POLL_MS * 2))
    expect(metaCalls(fetchMock)).toBe(before + 1)
  })

  it('switches a signed-in user to the maintenance page when any call answers 503 MAINTENANCE', async () => {
    openApp('/', {
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': envelope(testUser({ role: 'USER' })),
      '/api/v1/dashboard': MAINTENANCE_503,
    })

    expect(await screen.findByRole('heading', { name: 'Down for maintenance' })).toBeInTheDocument()
    expect(screen.getByText('Upgrading the database, back at 18:00')).toBeInTheDocument()
    expect(screen.queryByText(/Reconnecting/)).not.toBeInTheDocument()
  })

  it('lets a user sign out from the maintenance page', async () => {
    let signedOut = false
    openApp('/', {
      '/api/v1/meta': { body: metaEnvelope([], { maintenance: ON }) },
      '/api/v1/auth/me': () => (signedOut ? errorResponse(401, 'NOT_AUTHENTICATED') : envelope(testUser({ role: 'USER' }))),
      '/api/v1/auth/logout': () => {
        signedOut = true
        return envelope(null, 'Signed out')
      },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    expect(await findSignedOutHome()).toBeInTheDocument()
    expect(signedOut).toBe(true)
  })

  it('keeps administrators working, with a banner', async () => {
    openApp('/', {
      '/api/v1/meta': { body: metaEnvelope([], { maintenance: ON }) },
      '/api/v1/auth/me': envelope(testUser({ role: 'ADMIN' })),
    })

    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
    expect(screen.getByText('Maintenance mode is on: only administrators can use the app')).toBeInTheDocument()
    // Only a SUPER_ADMIN can open System Health.
    expect(screen.queryByRole('link', { name: 'Manage maintenance' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Down for maintenance' })).not.toBeInTheDocument()
  })

  it('links a super administrator to System Health from the banner', async () => {
    openApp('/', {
      '/api/v1/meta': { body: metaEnvelope([], { maintenance: ON }) },
      '/api/v1/auth/me': envelope(testUser({ role: 'SUPER_ADMIN' })),
    })
    expect(await screen.findByRole('link', { name: 'Manage maintenance' })).toHaveAttribute('href', '/admin/system?tab=maintenance')
  })

  it('shows no banner when maintenance is off', async () => {
    openApp('/', {
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': envelope(testUser({ role: 'ADMIN' })),
    })
    await screen.findByRole('heading', { name: HOME_HEADING })
    expect(screen.queryByText(/Maintenance mode is on/)).not.toBeInTheDocument()
  })

  it('tells people on the sign-in page, and shows the server message when sign-in is refused', async () => {
    openApp('/login', {
      '/api/v1/meta': { body: metaEnvelope([], { maintenance: ON }) },
      '/api/v1/auth/me': errorResponse(401, 'NOT_AUTHENTICATED'),
      '/api/v1/auth/login': errorResponse(503, 'MAINTENANCE', 'The application is being maintained. Please try again later.'),
    })

    const notice = await screen.findByText('Maintenance in progress. Only administrators can sign in.')
    expect(notice.closest('[role="alert"], [role="status"]') ?? notice.parentElement).toHaveTextContent('Upgrading the database, back at 18:00')

    await userEvent.type(screen.getByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'a long password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    // Shown once, as the error, not again in the notice.
    expect(await screen.findByRole('alert')).toHaveTextContent('The application is being maintained. Please try again later.')
    expect(screen.getAllByText('The application is being maintained. Please try again later.')).toHaveLength(1)
    expect(screen.getByText('Maintenance in progress. Only administrators can sign in.')).toBeInTheDocument()
  })

  it('shows the maintenance message on the set-password page', async () => {
    openApp('/set-password#token=abc', {
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': errorResponse(401, 'NOT_AUTHENTICATED'),
      '/api/v1/auth/password-link/inspect': MAINTENANCE_503,
    })
    expect(await screen.findByText('Upgrading the database, back at 18:00')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})

describe('reconnecting banner', () => {
  it.each([
    [502, 'BAD_GATEWAY'],
    [504, 'GATEWAY_TIMEOUT'],
    [503, 'DATABASE_UNAVAILABLE'],
  ])('appears on %i %s and goes away once the server and its database are ready again', async (status, code) => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let ready = false
    const fetchMock = openApp('/', {
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': envelope(testUser({ role: 'USER' })),
      '/api/v1/dashboard': errorResponse(status, code, 'Unavailable'),
      // The process answers throughout; only readiness says the database is back.
      '/api/v1/health/live': envelope({ status: 'ok' }),
      '/api/v1/health/ready': () => (ready ? envelope({ checks: { database: 'up' } }) : errorResponse(503, 'NOT_READY')),
    })

    const banner = await screen.findByText('Reconnecting…')
    expect(banner.closest('[role="status"]')).not.toBeNull()

    await act(() => vi.advanceTimersByTimeAsync(RECONNECT_POLL_MS))
    expect(screen.getByText('Reconnecting…')).toBeInTheDocument()

    ready = true
    await act(() => vi.advanceTimersByTimeAsync(RECONNECT_POLL_MS))
    await waitFor(() => expect(screen.queryByText('Reconnecting…')).not.toBeInTheDocument())

    // The failed request is not retried by itself.
    const dashboardCalls = fetchMock.mock.calls.filter(([request]) => new URL(request.url).pathname === '/api/v1/dashboard')
    expect(dashboardCalls).toHaveLength(1)
  })

  it('appears when the network fails', async () => {
    window.history.pushState({}, '', '/')
    const fetchMock = stubApi({
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': envelope(testUser({ role: 'USER' })),
    })
    const original = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (request: Request) =>
      new URL(request.url).pathname === '/api/v1/dashboard' ? Promise.reject(new TypeError('Failed to fetch')) : original(request),
    )
    render(<App />)
    expect(await screen.findByText('Reconnecting…')).toBeInTheDocument()
    expect(within(screen.getByText('Reconnecting…').closest('[role="status"]') as HTMLElement).getByText(/Repeat your last action/)).toBeInTheDocument()
  })
})

describe('starting during an outage', () => {
  it('shows the 503 page and continues by itself once the server is ready', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const onBack = vi.fn()
    let ready = false
    stubApi({ '/api/v1/health/ready': () => (ready ? envelope({ checks: { database: 'up' } }) : errorResponse(503, 'NOT_READY')) })
    render(<UiProvider><StartupError error={new ApiError(502)} onBack={onBack} /></UiProvider>)

    expect(screen.getByRole('heading', { name: 'Service unavailable' })).toBeInTheDocument()
    expect(screen.getByText(/continues by itself/)).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(RECONNECT_POLL_MS))
    expect(onBack).not.toHaveBeenCalled()

    ready = true
    await act(() => vi.advanceTimersByTimeAsync(RECONNECT_POLL_MS))
    await waitFor(() => expect(onBack).toHaveBeenCalledOnce())
  })

  it('does not wait for a fault that is not an outage', () => {
    stubApi({})
    render(<UiProvider><StartupError error={new ApiError(500)} onBack={vi.fn()} /></UiProvider>)
    expect(screen.getByRole('heading', { name: 'The application could not start.' })).toBeInTheDocument()
    expect(screen.queryByText(/continues by itself/)).not.toBeInTheDocument()
  })
})
