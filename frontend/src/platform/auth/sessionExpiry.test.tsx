import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/platform/api/client'
import { UiProvider } from '@/platform/ui'
import { envelope, errorResponse, stubApi, testUser } from '@/test/api'
import { otherTab } from '@/test/broadcastChannel'

import { useAuth } from './auth.hook'
import { AuthProvider } from './AuthProvider.view'
import { ACTIVITY_RENEWAL_INTERVAL_MS, SESSION_WARNING_LEAD_SECONDS, sessionDeadline } from './sessionExpiry.hook'

const T0 = new Date('2026-12-09T09:00:00Z').getTime()
const MINUTE = 60_000
const at = (ms: number) => new Date(T0 + ms).toISOString()

/** Session deadlines `idleIn` and `absoluteIn` milliseconds after T0. */
const session = (idleIn: number, absoluteIn: number) => ({ idleExpiresAt: at(idleIn), expiresAt: at(absoluteIn) })

function Probe() {
  const { state } = useAuth()
  const label = state.status === 'signedOut' ? `signedOut:${state.reason}` : state.status
  return <p data-testid="auth-state">{label}</p>
}

type Routes = Parameters<typeof stubApi>[0]

function renderAuth(userSession: ReturnType<typeof session>, routes: Routes = {}) {
  const fetchMock = stubApi({ '/api/v1/auth/me': envelope(testUser({ session: userSession })), ...routes })
  render(
    <UiProvider>
      <AuthProvider appKey="test">
        <Probe />
      </AuthProvider>
    </UiProvider>,
  )
  return fetchMock
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
/** Let /auth/me load and the countdown make its first check. */
const settle = async () => {
  for (let i = 0; i < 3; i++) await advance(0)
}
/** Fake timers and user-event's pointer sequence do not mix well; a plain click is enough here. */
const click = (element: HTMLElement) => act(() => {
  fireEvent.click(element)
})
const authState = () => screen.getByTestId('auth-state').textContent
const warning = () => screen.queryByRole('alertdialog')
const refreshCalls = (fetchMock: ReturnType<typeof stubApi>) =>
  fetchMock.mock.calls.filter(([request]) => new URL(request.url).pathname === '/api/v1/auth/refresh')

beforeEach(() => {
  vi.useFakeTimers({ now: T0 })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('sessionDeadline', () => {
  it('ends at the earlier deadline and can be extended only while the idle one comes first', () => {
    expect(sessionDeadline(session(5 * MINUTE, 60 * MINUTE))).toEqual({ endsAt: T0 + 5 * MINUTE, extendable: true })
    expect(sessionDeadline(session(60 * MINUTE, 5 * MINUTE))).toEqual({ endsAt: T0 + 5 * MINUTE, extendable: false })
    expect(sessionDeadline(session(5 * MINUTE, 5 * MINUTE))).toEqual({ endsAt: T0 + 5 * MINUTE, extendable: false })
    expect(sessionDeadline({ idleExpiresAt: 'soon', expiresAt: at(0) })).toBeNull()
    expect(sessionDeadline(undefined)).toBeNull()
  })
})

describe('session expiry warning', () => {
  it(`appears ${SESSION_WARNING_LEAD_SECONDS} s before the idle deadline, counts down and focuses "Stay signed in"`, async () => {
    renderAuth(session(5 * MINUTE, 600 * MINUTE))
    await settle()
    expect(authState()).toBe('signedIn')

    await advance(4 * MINUTE - 1000)
    expect(warning()).not.toBeInTheDocument()

    await advance(1000)
    const dialog = screen.getByRole('alertdialog', { name: 'Your session is about to expire' })
    expect(dialog).toHaveTextContent('For your security you will be signed out in 1:00.')
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Stay signed in' })).toHaveFocus())
    // The countdown lives in the dialog's description: read when it opens, not a live region.
    expect(dialog.querySelector('[aria-live]')).toBeNull()

    await advance(1000)
    expect(dialog).toHaveTextContent('signed out in 0:59.')
    await advance(29_000)
    expect(dialog).toHaveTextContent('signed out in 0:30.')
  })

  it('stays signed in: one refresh moves the deadline, closes the warning and tells the other tabs', async () => {
    const tab = otherTab()
    const fetchMock = renderAuth(session(3 * MINUTE, 600 * MINUTE), {
      '/api/v1/auth/refresh': envelope(testUser({ session: session(480 * MINUTE, 600 * MINUTE) })),
    })
    await settle()
    await advance(2 * MINUTE)
    expect(warning()).toBeInTheDocument()

    click(screen.getByRole('button', { name: 'Stay signed in' }))
    await vi.waitFor(() => expect(warning()).not.toBeInTheDocument())

    expect(refreshCalls(fetchMock)).toHaveLength(1)
    expect(refreshCalls(fetchMock)[0]?.[0].method).toBe('POST')
    expect(tab.received).toEqual([{ type: 'refreshed', userId: 1, session: session(480 * MINUTE, 600 * MINUTE) }])
    // Past the old deadline the session carries on.
    await advance(5 * MINUTE)
    expect(authState()).toBe('signedIn')
    expect(warning()).not.toBeInTheDocument()
  })

  it('keeps the warning with a message when staying signed in fails for another reason than a lost session', async () => {
    renderAuth(session(MINUTE, 600 * MINUTE), {
      '/api/v1/auth/refresh': { ...errorResponse(429, 'RATE_LIMITED'), headers: { 'Retry-After': '5' } },
    })
    await settle()
    click(screen.getByRole('button', { name: 'Stay signed in' }))

    expect(await vi.waitFor(() => screen.getByRole('alert'))).toHaveTextContent('Could not keep you signed in.')
    expect(warning()).toBeInTheDocument()
    expect(authState()).toBe('signedIn')
  })

  it('ends the session when staying signed in finds it already gone', async () => {
    renderAuth(session(MINUTE, 600 * MINUTE), { '/api/v1/auth/refresh': errorResponse(401, 'SESSION_EXPIRED') })
    await settle()
    click(screen.getByRole('button', { name: 'Stay signed in' }))
    await vi.waitFor(() => expect(authState()).toBe('signedOut:ended'))
  })

  it('cannot be extended when the absolute limit comes first: no "Stay signed in", only when it ends', async () => {
    const fetchMock = renderAuth(session(480 * MINUTE, MINUTE))
    await settle()

    const dialog = screen.getByRole('alertdialog', { name: 'Your session is about to end' })
    expect(dialog).toHaveTextContent(/cannot be extended\. It ends at .+ \(in 1:00\)\./)
    expect(screen.queryByRole('button', { name: 'Stay signed in' })).not.toBeInTheDocument()
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'OK' })).toHaveFocus())

    // Acknowledged: it closes, makes no request, and the session still ends on time.
    click(screen.getByRole('button', { name: 'OK' }))
    await vi.waitFor(() => expect(warning()).not.toBeInTheDocument())
    expect(refreshCalls(fetchMock)).toHaveLength(0)
    await advance(MINUTE)
    expect(authState()).toBe('signedOut:ended')
  })

  it('ends the session here at the deadline, as "ended"', async () => {
    renderAuth(session(3 * MINUTE, 600 * MINUTE))
    await advance(3 * MINUTE - 1000)
    expect(authState()).toBe('signedIn')
    await advance(1000)
    expect(authState()).toBe('signedOut:ended')
    await vi.waitFor(() => expect(warning()).not.toBeInTheDocument())
  })

  it('signs out from the warning', async () => {
    const tab = otherTab()
    const fetchMock = renderAuth(session(MINUTE, 600 * MINUTE), { '/api/v1/auth/logout': envelope(null) })
    await settle()
    click(screen.getByRole('button', { name: 'Sign out' }))

    await vi.waitFor(() => expect(authState()).toBe('signedOut:explicit'))
    expect(fetchMock.mock.calls.some(([request]) => new URL(request.url).pathname === '/api/v1/auth/logout')).toBe(true)
    expect(tab.received).toEqual([{ type: 'signed-out' }])
  })

  it('closes when an automatic refresh (an expired access token) moves the deadline', async () => {
    let expired = true
    const fetchMock = renderAuth(session(MINUTE, 600 * MINUTE), {
      '/api/v1/dashboard': () => (expired ? errorResponse(401, 'ACCESS_TOKEN_EXPIRED') : envelope({ cards: [] })),
      '/api/v1/auth/refresh': () => {
        expired = false
        return envelope(testUser({ session: session(480 * MINUTE, 600 * MINUTE) }))
      },
    })
    await settle()
    expect(warning()).toBeInTheDocument()

    await act(async () => {
      await api.GET('/api/v1/dashboard')
    })
    await vi.waitFor(() => expect(warning()).not.toBeInTheDocument())
    expect(refreshCalls(fetchMock)).toHaveLength(1)
  })

  it('closes when another tab refreshed the session', async () => {
    const tab = otherTab()
    renderAuth(session(MINUTE, 600 * MINUTE))
    await settle()
    expect(warning()).toBeInTheDocument()

    await act(async () => tab.post({ type: 'refreshed', userId: 1, session: session(480 * MINUTE, 600 * MINUTE) }))
    await vi.waitFor(() => expect(warning()).not.toBeInTheDocument())
    await advance(5 * MINUTE)
    expect(authState()).toBe('signedIn')
  })

  it("ignores another user's refresh", async () => {
    const tab = otherTab()
    renderAuth(session(MINUTE, 600 * MINUTE))
    await settle()
    await act(async () => tab.post({ type: 'refreshed', userId: 99, session: session(480 * MINUTE, 600 * MINUTE) }))
    await settle()
    expect(warning()).toBeInTheDocument()
  })

  it('trusts the server over a device clock that is ahead: a deadline already past on arrival is ignored', async () => {
    renderAuth(session(-MINUTE, 600 * MINUTE))
    await advance(10 * MINUTE)
    expect(authState()).toBe('signedIn')
    expect(warning()).not.toBeInTheDocument()
  })
})

describe('renewal while the page is in use', () => {
  const press = () => act(() => {
    fireEvent.keyDown(window, { key: 'a' })
  })
  const renewed = () => envelope(testUser({ session: session(20 * MINUTE, 600 * MINUTE) }))

  it('renews quietly on input, at most once a minute, so an active user never sees the warning', async () => {
    const fetchMock = renderAuth(session(10 * MINUTE, 600 * MINUTE), { '/api/v1/auth/refresh': renewed })
    await settle()

    press()
    await settle()
    expect(refreshCalls(fetchMock)).toHaveLength(0)

    await advance(ACTIVITY_RENEWAL_INTERVAL_MS)
    press()
    press()
    act(() => {
      fireEvent.wheel(window)
    })
    await vi.waitFor(() => expect(refreshCalls(fetchMock)).toHaveLength(1))
    await settle()

    // Well past the first deadline the user is still signed in and was never warned.
    await advance(12 * MINUTE)
    expect(authState()).toBe('signedIn')
    expect(warning()).not.toBeInTheDocument()
  })

  it('does not renew while the warning is showing: the user has to answer it', async () => {
    const fetchMock = renderAuth(session(MINUTE, 600 * MINUTE), { '/api/v1/auth/refresh': renewed })
    await settle()
    expect(warning()).toBeInTheDocument()

    await advance(30_000)
    press()
    await settle()
    expect(refreshCalls(fetchMock)).toHaveLength(0)
  })

  it('does not renew a session that cannot be extended', async () => {
    const fetchMock = renderAuth(session(600 * MINUTE, 300 * MINUTE), { '/api/v1/auth/refresh': renewed })
    await settle()
    await advance(2 * ACTIVITY_RENEWAL_INTERVAL_MS)
    press()
    await settle()
    expect(refreshCalls(fetchMock)).toHaveLength(0)
  })
})
