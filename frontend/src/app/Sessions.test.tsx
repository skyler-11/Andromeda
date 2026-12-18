import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openUserAction } from '@/test/userActions'
import { afterEach, describe, expect, it } from 'vitest'

import { DevicesPage } from '@/platform/sessions/Devices.view'
import type { ManagedUser } from '@/platform/users/users.api'
import { envelope, errorResponse, metaEnvelope, stubApi, testUser } from '@/test/api'
import { renderPage } from '@/test/render'

import { App } from './App'

const EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const now = () => new Date().toISOString()

const session = (id: string, current: boolean, userAgent: string | null, ipAddress: string | null = '10.0.0.5') => ({
  id,
  createdAt: now(),
  lastUsedAt: now(),
  expiresAt: now(),
  userAgent,
  ipAddress,
  current,
})

const mine = [session('s-1', true, EDGE), session('s-2', false, IPHONE, '10.0.0.9')]

/** The session list item whose text mentions `text`, if any. */
const item = (text: string, scope: HTMLElement = document.body) =>
  Array.from(scope.querySelectorAll('li')).find((li) => li.textContent?.includes(text)) ?? null

const deletes = (fetchMock: ReturnType<typeof stubApi>) =>
  fetchMock.mock.calls.filter(([request]) => request.method === 'DELETE').map(([request]) => new URL(request.url).pathname)

afterEach(() => {
  document.cookie = 'test_csrf=; Max-Age=0; Path=/'
})

describe('signed-in devices page', () => {
  it('lists sessions with readable devices and marks this one', async () => {
    stubApi({ '/api/v1/auth/sessions': envelope(mine) })
    renderPage(<DevicesPage />, { role: 'USER' })

    await screen.findByRole('list', { name: 'Active sessions' })
    const current = item('Edge on Windows')!
    expect(current).toHaveTextContent('This device')
    expect(within(current).queryByRole('button')).not.toBeInTheDocument()
    const other = item('Safari on iPhone')!
    expect(other).toHaveTextContent('10.0.0.9')
    expect(other).not.toHaveTextContent('This device')
    // On this device's accent tint muted text would be under 4.5:1 (dark theme); e2e a11y.spec.ts measures it.
    expect(within(current).getByText(/Last active/).parentElement).toHaveClass('text-fg')
    expect(within(other).getByText(/Last active/).parentElement).toHaveClass('text-fg-muted')
  })

  it('signs out one other session and reloads the list', async () => {
    let list = mine
    const fetchMock = stubApi({
      '/api/v1/auth/sessions': () => envelope(list),
      '/api/v1/auth/sessions/s-2': () => {
        list = mine.slice(0, 1)
        return envelope(null, 'Session signed out')
      },
    })
    renderPage(<DevicesPage />, { role: 'USER' })
    await userEvent.click(await screen.findByRole('button', { name: /^Sign out Safari on iPhone/ }))

    expect(await screen.findByText('Session signed out')).toBeInTheDocument()
    expect(deletes(fetchMock)).toEqual(['/api/v1/auth/sessions/s-2'])
    await waitFor(() => expect(item('Safari on iPhone')).toBeNull())
    expect(screen.getByRole('button', { name: 'Sign out everywhere else' })).toBeDisabled()
  })

  it.each(['SESSION_NOT_FOUND', 'CURRENT_SESSION'])('refreshes the list when the server answers %s', async (code) => {
    let loads = 0
    stubApi({
      '/api/v1/auth/sessions': () => {
        loads += 1
        return envelope(loads === 1 ? mine : mine.slice(0, 1))
      },
      '/api/v1/auth/sessions/s-2': errorResponse(code === 'CURRENT_SESSION' ? 400 : 404, code),
    })
    renderPage(<DevicesPage />, { role: 'USER' })
    await userEvent.click(await screen.findByRole('button', { name: /^Sign out Safari on iPhone/ }))

    expect(await screen.findByText(/the list has been refreshed/)).toBeInTheDocument()
    await waitFor(() => expect(item('Safari on iPhone')).toBeNull())
    expect(loads).toBe(2)
  })

  it('asks before signing out everywhere else', async () => {
    let posts = 0
    stubApi({
      '/api/v1/auth/sessions': envelope(mine),
      '/api/v1/auth/sessions/revoke-others': () => {
        posts += 1
        return envelope({ count: 1 }, 'Signed out 1 other session')
      },
    })
    renderPage(<DevicesPage />, { role: 'USER' })
    const button = await screen.findByRole('button', { name: 'Sign out everywhere else' })
    await waitFor(() => expect(button).toBeEnabled())

    await userEvent.click(button)
    let dialog = await screen.findByRole('alertdialog', { name: 'Sign out everywhere else?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(posts).toBe(0)

    await userEvent.click(button)
    dialog = await screen.findByRole('alertdialog', { name: 'Sign out everywhere else?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sign out everywhere else' }))
    expect(await screen.findByText('Signed out 1 other session')).toBeInTheDocument()
    expect(posts).toBe(1)
  })
})

describe('users: sessions dialog', () => {
  const alex: ManagedUser = {
    id: 2,
    username: 'alex',
    displayName: 'Alex Example',
    email: null,
    role: 'USER',
    isActive: true,
    mustChangePassword: false,
    lockedUntil: null,
    requiresUnlock: false,
    lastLoginAt: null,
    createdAt: '2026-01-01T00:00:00Z',
  }

  it("lists a user's sessions and signs them out everywhere after confirming", async () => {
    let sessions = [session('a-1', false, IPHONE)]
    let revokes = 0
    window.history.pushState({}, '', '/admin/users')
    stubApi({
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': envelope(testUser({ role: 'ADMIN' })),
      '/api/v1/admin/users': envelope({ items: [alex], page: 1, pageSize: 25, total: 1, totalPages: 1 }),
      '/api/v1/admin/users/2/sessions': () => envelope(sessions),
      '/api/v1/admin/users/2/sessions/revoke': () => {
        revokes += 1
        sessions = []
        return envelope({ count: 1 }, 'Signed alex out of 1 session')
      },
    })
    render(<App />)

    await openUserAction('alex', 'Sessions for alex')
    const dialog = await screen.findByRole('dialog', { name: 'Sessions for alex' })
    await within(dialog).findByRole('list', { name: 'Sessions for alex' })
    expect(item('Safari on iPhone', dialog)).not.toBeNull()
    expect(within(dialog).queryByText('This device')).not.toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Sign out everywhere' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Sign alex out everywhere?' })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Sign out everywhere' }))

    expect(await screen.findByText('Signed alex out of 1 session')).toBeInTheDocument()
    expect(revokes).toBe(1)
    expect(await within(dialog).findByText('alex is not signed in anywhere.')).toBeInTheDocument()
  })
})
