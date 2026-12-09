import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import type { ManagedUser } from '@/platform/users/users.api'
import { continueToSignIn } from '@/test/account'
import { envelope, errorResponse, HOME_HEADING, metaEnvelope, stubApi, testUser } from '@/test/api'

import { App } from './App'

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

const page = (items: ManagedUser[], number: number, totalPages = 2) =>
  envelope({ items, page: number, pageSize: 25, total: totalPages * 25, totalPages })

afterEach(() => {
  document.cookie = 'test_csrf=; Max-Age=0; Path=/'
})

describe('server data', () => {
  it('keeps the current page on screen while the next one loads', async () => {
    let releaseSecond: () => void = () => undefined
    window.history.pushState({}, '', '/admin/users')
    stubApi({
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': envelope(testUser({ role: 'ADMIN' })),
      '/api/v1/admin/users': (request) => {
        if (new URL(request.url).searchParams.get('page') === '2') {
          return new Promise((resolve) => (releaseSecond = () => resolve(page([managed(3, 'carol')], 2))))
        }
        return page([managed(2, 'bob')], 1)
      },
    })
    render(<App />)
    expect(await screen.findByRole('rowheader', { name: 'bob' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /next/i }))
    // No skeleton and no empty table: the previous rows stay until page 2 arrives.
    expect(screen.getByRole('rowheader', { name: 'bob' })).toBeInTheDocument()
    expect(screen.queryByText('Loading users…')).not.toBeInTheDocument()

    releaseSecond()
    expect(await screen.findByRole('rowheader', { name: 'carol' })).toBeInTheDocument()
    expect(screen.queryByRole('rowheader', { name: 'bob' })).not.toBeInTheDocument()
  })

  it('never shows one account’s cached data to the next account signed in here', async () => {
    let signedIn: 'alice' | 'bea' | null = 'alice'
    let releaseBeaList: () => void = () => undefined
    window.history.pushState({}, '', '/admin/users')
    stubApi({
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': () =>
        signedIn ? envelope(testUser({ username: signedIn, displayName: signedIn, role: 'ADMIN' })) : errorResponse(401, 'NOT_AUTHENTICATED'),
      '/api/v1/auth/logout': () => {
        signedIn = null
        return envelope(null, 'Signed out')
      },
      '/api/v1/auth/login': () => {
        signedIn = 'bea'
        return envelope(testUser({ id: 7, username: 'bea', displayName: 'bea', role: 'ADMIN' }))
      },
      '/api/v1/dashboard': envelope({ cards: [] }),
      '/api/v1/admin/users': () =>
        signedIn === 'alice'
          ? page([managed(2, 'alice-only-account')], 1, 1)
          : new Promise((resolve) => (releaseBeaList = () => resolve(page([managed(9, 'bea-account')], 1, 1)))),
    })
    render(<App />)
    expect(await screen.findByRole('rowheader', { name: 'alice-only-account' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'alice' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
    await continueToSignIn()
    await userEvent.type(await screen.findByLabelText('Username'), 'bea')
    await userEvent.type(screen.getByLabelText('Password'), 'a long password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    // After a deliberate sign-out the next person starts at Home, not on alice's last page.
    expect(await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening), bea$/ })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
    window.history.pushState({}, '', '/admin/users')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await screen.findByRole('heading', { name: 'User management' })
    expect(screen.getByRole('button', { name: 'bea' })).toBeInTheDocument()
    expect(screen.queryByRole('rowheader', { name: 'alice-only-account' })).not.toBeInTheDocument()
    releaseBeaList()
    expect(await screen.findByRole('rowheader', { name: 'bea-account' })).toBeInTheDocument()
  })
})

describe('return to the requested page after signing in', () => {
  function signInFrom(from: unknown, previousUserId?: number) {
    let signedIn = false
    // React Router keeps navigation state under `usr` in the history entry.
    window.history.pushState({ usr: { from, userId: previousUserId }, key: 'test', idx: 0 }, '', '/login')
    stubApi({
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': () => (signedIn ? envelope(testUser({ role: 'ADMIN' })) : errorResponse(401, 'NOT_AUTHENTICATED')),
      '/api/v1/auth/login': () => {
        signedIn = true
        return envelope(testUser({ role: 'ADMIN' }))
      },
      '/api/v1/dashboard': envelope({ cards: [] }),
      '/api/v1/admin/users': page([], 1, 0),
    })
    render(<App />)
  }

  async function submit() {
    await userEvent.type(await screen.findByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'a long password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  }

  it('returns to a page inside the app', async () => {
    signInFrom('/admin/users?page=2')
    await submit()
    await waitFor(() => expect(`${window.location.pathname}${window.location.search}`).toBe('/admin/users?page=2'))
  })

  it('returns the same user to their page after their session ended', async () => {
    signInFrom('/admin/users?page=2', testUser().id)
    await submit()
    await waitFor(() => expect(`${window.location.pathname}${window.location.search}`).toBe('/admin/users?page=2'))
  })

  it("sends a different user home instead of to the previous user's page", async () => {
    signInFrom('/admin/users?page=2', testUser().id + 100)
    await submit()
    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })

  it.each(['//evil.example', '/\\evil.example', '/\t/evil.example', 'https://evil.example/', 'javascript:alert(1)'])(
    'goes home instead of to %j',
    async (from) => {
      const origin = window.location.origin
      signInFrom(from)
      await submit()
      expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
      expect(window.location.pathname).toBe('/')
      expect(window.location.origin).toBe(origin)
    },
  )
})
