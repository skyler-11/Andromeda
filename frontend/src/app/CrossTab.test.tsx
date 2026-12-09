import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { LANDING } from '@/app/brand'
import { extendSession } from '@/platform/api/client'
import type { ManagedUser } from '@/platform/users/users.api'
import { signOutFromAccountMenu } from '@/test/account'
import { envelope, errorResponse, HOME_HEADING, metaEnvelope, SIGN_IN_HEADING, stubApi, testUser } from '@/test/api'
import { otherTab } from '@/test/broadcastChannel'

import { App } from './App'

const ENDED = 'Your session has ended. Sign in again to continue.'
const OTHER_TAB = 'You signed out in another tab.'

const managed = (id: number, username: string): ManagedUser => ({
  id,
  username,
  displayName: username,
  email: null,
  role: 'USER',
  isActive: true,
  mustChangePassword: false,
  lockedUntil: null,
  requiresUnlock: false,
  lastLoginAt: null,
  createdAt: '2026-01-01T00:00:00Z',
})

const usersPage = (items: ManagedUser[]) => envelope({ items, page: 1, pageSize: 25, total: items.length, totalPages: 1 })

/** The server as every tab sees it: whoever signed in last, in any tab, is who /auth/me returns. */
function server(initial: 'alice' | 'bea' | null, routes: Parameters<typeof stubApi>[0] = {}) {
  const state = { who: initial }
  const users = {
    alice: testUser({ role: 'ADMIN' }),
    bea: testUser({ id: 7, username: 'bea', displayName: 'Bea Roe', role: 'ADMIN' }),
  }
  stubApi({
    '/api/v1/meta': { body: metaEnvelope() },
    '/api/v1/auth/me': () => (state.who ? envelope(users[state.who]) : errorResponse(401, 'NOT_AUTHENTICATED')),
    '/api/v1/auth/login': () => {
      state.who = 'alice'
      return envelope(users.alice)
    },
    '/api/v1/auth/logout': () => {
      state.who = null
      return envelope(null, 'Signed out')
    },
    '/api/v1/auth/refresh': () => (state.who ? envelope(users[state.who]) : errorResponse(401, 'SESSION_EXPIRED')),
    '/api/v1/dashboard': envelope({ cards: [] }),
    ...routes,
  })
  return { state }
}

afterEach(() => {
  document.cookie = 'test_csrf=; Max-Age=0; Path=/'
})

describe('signing out in another tab', () => {
  it('signs this tab out too, with its own notice on the sign-in page', async () => {
    const { state } = server('alice')
    const tab = otherTab()
    window.history.pushState({}, '', '/account')
    render(<App />)
    expect(await screen.findByRole('button', { name: 'Alice Doe' })).toBeInTheDocument()

    state.who = null
    await act(async () => tab.post({ type: 'signed-out' }))

    expect(await screen.findByRole('heading', { name: SIGN_IN_HEADING })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
    expect(screen.getByText(OTHER_TAB).closest('[role="status"]')).toBeInTheDocument()
    expect(screen.queryByText(ENDED)).not.toBeInTheDocument()
  })

  it('does not disturb a tab that is already signed out', async () => {
    server(null)
    const tab = otherTab()
    window.history.pushState({}, '', '/login')
    render(<App />)
    await screen.findByRole('heading', { name: SIGN_IN_HEADING })

    await act(async () => tab.post({ type: 'signed-out' }))
    expect(screen.queryByText(OTHER_TAB)).not.toBeInTheDocument()
  })
})

describe('signing in in another tab', () => {
  it.each(['/login', ...(LANDING ? ['/welcome'] : [])])('moves a tab waiting on %s into the app', async (path) => {
    const { state } = server(null)
    const tab = otherTab()
    window.history.pushState({}, '', path)
    render(<App />)
    if (path === '/login') await screen.findByRole('heading', { name: SIGN_IN_HEADING })
    else await screen.findByRole('heading', { level: 1, name: LANDING?.headline }, { timeout: 10000 })

    state.who = 'alice'
    await act(async () => tab.post({ type: 'signed-in', userId: 1 }))

    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })

  it("resets this tab for a different user and never shows the previous user's cached data", async () => {
    let releaseBea: () => void = () => undefined
    const { state } = server('alice', {
      '/api/v1/admin/users': () =>
        state.who === 'alice'
          ? usersPage([managed(2, 'alice-only-account')])
          : new Promise((resolve) => (releaseBea = () => resolve(usersPage([managed(9, 'bea-account')])))),
    })
    const tab = otherTab()
    window.history.pushState({}, '', '/admin/users')
    render(<App />)
    expect(await screen.findByRole('rowheader', { name: 'alice-only-account' })).toBeInTheDocument()

    state.who = 'bea'
    await act(async () => tab.post({ type: 'signed-in', userId: 7 }))

    // Bea starts at Home, not on Alice's page.
    expect(await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening), Bea Roe$/ })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
    window.history.pushState({}, '', '/admin/users')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await screen.findByRole('heading', { name: 'User management' })
    expect(screen.queryByRole('rowheader', { name: 'alice-only-account' })).not.toBeInTheDocument()
    releaseBea()
    expect(await screen.findByRole('rowheader', { name: 'bea-account' })).toBeInTheDocument()
  })

  it('keeps a tab of the same user where it is', async () => {
    server('alice')
    const tab = otherTab()
    window.history.pushState({}, '', '/account')
    render(<App />)
    await screen.findByRole('button', { name: 'Alice Doe' })

    await act(async () => tab.post({ type: 'signed-in', userId: 1 }))
    await waitFor(() => expect(window.location.pathname).toBe('/account'))
    expect(screen.getByRole('button', { name: 'Alice Doe' })).toBeInTheDocument()
  })
})

describe('what this tab tells the others', () => {
  it('announces sign-in, refresh and sign-out with nothing but the user ID and deadlines', async () => {
    server(null)
    const tab = otherTab()
    window.history.pushState({}, '', '/login')
    render(<App />)

    await userEvent.type(await screen.findByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'a long password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await screen.findByRole('heading', { name: HOME_HEADING })
    await waitFor(() => expect(tab.received).toEqual([{ type: 'signed-in', userId: 1 }]))

    await act(async () => {
      await extendSession()
    })
    await waitFor(() => expect(tab.received).toHaveLength(2))
    expect(tab.received[1]).toEqual({ type: 'refreshed', userId: 1, session: testUser().session })

    await signOutFromAccountMenu()
    await waitFor(() => expect(tab.received).toHaveLength(3))
    expect(tab.received[2]).toEqual({ type: 'signed-out' })
    expect(JSON.stringify(tab.received)).not.toMatch(/alice|Alice|token/i)
  })
})

describe('the sign-in notice', () => {
  it('says the session has ended when it ended here', async () => {
    const { state } = server('alice')
    window.history.pushState({}, '', '/account')
    render(<App />)
    await screen.findByRole('button', { name: 'Alice Doe' })

    state.who = null
    await act(async () => {
      await extendSession()
    })

    expect(await screen.findByRole('heading', { name: SIGN_IN_HEADING })).toBeInTheDocument()
    expect(screen.getByText(ENDED).closest('[role="status"]')).toBeInTheDocument()
  })

  it('shows nothing when simply arriving at sign-in', async () => {
    server(null)
    window.history.pushState({}, '', '/login')
    render(<App />)
    await screen.findByRole('heading', { name: SIGN_IN_HEADING })
    expect(screen.queryByText(ENDED)).not.toBeInTheDocument()
    expect(screen.queryByText(OTHER_TAB)).not.toBeInTheDocument()
  })
})
