import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import type { Role } from '@/platform/auth/auth.api'
import type { ManagedUser } from '@/platform/users/users.api'
import { continueToSignIn, findSignedOutHome, signOutFromAccountMenu } from '@/test/account'
import { envelope, errorResponse, HOME_HEADING, metaEnvelope, SIGN_IN_HEADING, stubApi, testUser } from '@/test/api'

import { App } from './App'

const user: ManagedUser = {
  id: 2,
  username: 'alex',
  displayName: 'Alex Example',
  email: 'alex@example.test',
  role: 'USER',
  isActive: true,
  mustChangePassword: false,
  lockedUntil: null,
  requiresUnlock: false,
  lastLoginAt: null,
  createdAt: '2026-01-01T00:00:00Z',
}

function userPage(items: ManagedUser[], page = 1, total = items.length, totalPages = total ? 1 : 0) {
  return envelope({ items, page, pageSize: 25, total, totalPages })
}

function renderUsers(routes: Parameters<typeof stubApi>[0], role: Role = 'ADMIN') {
  window.history.pushState({}, '', '/admin/users')
  const fetchMock = stubApi({
    '/api/v1/meta': { body: metaEnvelope() },
    '/api/v1/auth/me': envelope(testUser({ role })),
    ...routes,
  })
  render(<App />)
  return fetchMock
}

afterEach(() => {
  document.cookie = 'test_csrf=; Max-Age=0; Path=/'
})

describe('User management navigation', () => {
  it.each<Role>(['ADMIN', 'SUPER_ADMIN'])('shows user management to %s', async (role) => {
    renderUsers({ '/api/v1/admin/users': userPage([]) }, role)

    expect(await screen.findByRole('heading', { name: 'User management' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/admin/users')
    expect(await screen.findByText('No users found.')).toBeInTheDocument()
  })

  it('hides the link and does not request the list for an ordinary user', async () => {
    const fetchMock = renderUsers({}, 'USER')

    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([request]) => new URL(request.url).pathname === '/api/v1/admin/users')).toBe(false)
  })

  it('redirects signed-out visitors to sign in', async () => {
    renderUsers({ '/api/v1/auth/me': errorResponse(401, 'NOT_AUTHENTICATED') })

    expect(await screen.findByRole('heading', { name: SIGN_IN_HEADING })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
  })
})

describe('User management list', () => {
  it('searches and moves between pages using the API', async () => {
    const secondUser = { ...user, id: 3, username: 'bea', displayName: 'Bea Example' }
    const fetchMock = renderUsers({
      '/api/v1/admin/users': (request) => {
        const query = new URL(request.url).searchParams
        if (query.get('search') === 'bea') return userPage([secondUser])
        return query.get('page') === '2' ? userPage([secondUser], 2, 26, 2) : userPage([user], 1, 26, 2)
      },
    })

    expect(await screen.findByRole('row', { name: /Alex Example/ })).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 2 - 26 users')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('row', { name: /Bea Example/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Search users'), 'bea')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))

    expect(await screen.findByText('Page 1 of 1 - 1 user')).toBeInTheDocument()
    expect(
      fetchMock.mock.calls.some(([request]) => {
        const query = new URL(request.url).searchParams
        return query.get('page') === '1' && query.get('pageSize') === '25' && query.get('search') === 'bea'
      }),
    ).toBe(true)
  })

  it('shows a loading failure and lets the administrator retry', async () => {
    let attempts = 0
    renderUsers({
      '/api/v1/admin/users': () => {
        attempts += 1
        return attempts === 1 ? errorResponse(503, 'NOT_READY', 'Service is not ready') : userPage([])
      },
    })

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Service is not ready')
    // The failed request's ID, for support.
    expect(alert).toHaveTextContent(/Reference:\s*test/)
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('No users found.')).toBeInTheDocument()
  })

  it('does not replace newer search results with an older response', async () => {
    let resolveSlow: (response: ReturnType<typeof userPage>) => void = () => {
      throw new Error('Slow search was not started')
    }
    const slow = new Promise<ReturnType<typeof userPage>>((resolve) => {
      resolveSlow = resolve
    })
    const secondUser = { ...user, id: 3, username: 'bea', displayName: 'Bea Example' }
    const fetchMock = renderUsers({
      '/api/v1/admin/users': (request) => {
        const search = new URL(request.url).searchParams.get('search')
        if (search === 'slow') return slow
        if (search === 'bea') return userPage([secondUser])
        return userPage([user])
      },
    })

    await screen.findByRole('row', { name: /Alex Example/ })
    await userEvent.type(screen.getByLabelText('Search users'), 'slow')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([request]) => new URL(request.url).searchParams.get('search') === 'slow')).toBe(true)
    })
    await userEvent.clear(screen.getByLabelText('Search users'))
    await userEvent.type(screen.getByLabelText('Search users'), 'bea')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByRole('row', { name: /Bea Example/ })).toBeInTheDocument()

    await act(async () => {
      resolveSlow(userPage([user]))
      await slow
    })
    expect(screen.queryByRole('row', { name: /Alex Example/ })).not.toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Bea Example/ })).toBeInTheDocument()
  })

  it('rechecks the signed-in role if the server denies access', async () => {
    let meRequests = 0
    renderUsers({
      '/api/v1/auth/me': () => envelope(testUser({ role: ++meRequests === 1 ? 'ADMIN' : 'USER' })),
      '/api/v1/admin/users': errorResponse(403, 'FORBIDDEN', 'You do not have permission to do this'),
    })

    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
  })

  it('does not restore a signed-out session when an identity refresh finishes late', async () => {
    let finishRefresh: (response: ReturnType<typeof envelope>) => void = () => {
      throw new Error('Identity refresh was not started')
    }
    const pending = new Promise<ReturnType<typeof envelope>>((resolve) => {
      finishRefresh = resolve
    })
    let meRequests = 0
    renderUsers({
      '/api/v1/auth/me': () =>
        ++meRequests === 1 ? envelope(testUser({ role: 'ADMIN' })) : pending,
      '/api/v1/admin/users': errorResponse(403, 'FORBIDDEN'),
      '/api/v1/auth/logout': envelope(null),
    })

    await screen.findByRole('button', { name: 'Alice Doe' })
    await waitFor(() => expect(meRequests).toBe(2))
    await signOutFromAccountMenu()
    const signedOutHome = await findSignedOutHome()

    await act(async () => {
      finishRefresh(envelope(testUser({ role: 'ADMIN' })))
      await pending
    })
    expect(signedOutHome).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Alice Doe' })).not.toBeInTheDocument()
  })

  it('does not sign out a new session when an old identity refresh fails late', async () => {
    let finishRefresh: (response: ReturnType<typeof errorResponse>) => void = () => {
      throw new Error('Identity refresh was not started')
    }
    const pending = new Promise<ReturnType<typeof errorResponse>>((resolve) => {
      finishRefresh = resolve
    })
    let meRequests = 0
    renderUsers({
      '/api/v1/auth/me': () =>
        ++meRequests === 1 ? envelope(testUser({ role: 'ADMIN' })) : pending,
      '/api/v1/admin/users': errorResponse(403, 'FORBIDDEN'),
      '/api/v1/auth/logout': envelope(null),
      '/api/v1/auth/login': envelope(testUser({ username: 'bea', role: 'USER' })),
    })

    await screen.findByRole('button', { name: 'Alice Doe' })
    await waitFor(() => expect(meRequests).toBe(2))
    await signOutFromAccountMenu()
    await continueToSignIn()
    await userEvent.type(await screen.findByLabelText('Username'), 'bea')
    await userEvent.type(screen.getByLabelText('Password'), 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    // A deliberate sign-out means the next person starts at Home.
    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()

    await act(async () => {
      finishRefresh(errorResponse(401, 'NOT_AUTHENTICATED'))
      await pending
    })
    expect(screen.getByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Alice Doe' })).toBeInTheDocument()
  })
})

describe('User management actions', () => {
  it('creates a USER with the session CSRF token and refreshes the list', async () => {
    document.cookie = 'test_csrf=test-token; Path=/'
    let createdBody: unknown
    let csrfHeader: string | null = null
    let items = [user]
    renderUsers({
      '/api/v1/admin/users': async (request) => {
        if (request.method === 'GET') return userPage(items)
        createdBody = await request.json()
        csrfHeader = request.headers.get('X-CSRF-Token')
        const created = { ...user, id: 3, username: 'bea', displayName: 'Bea Example', mustChangePassword: true }
        items = [created, user]
        return { ...envelope(created), status: 201 }
      },
    })

    await screen.findByRole('row', { name: /Alex Example/ })
    await userEvent.click(screen.getByRole('button', { name: 'Add user' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add user' })
    await waitFor(() => expect(within(dialog).getByLabelText('Username')).toHaveFocus())
    // A modal dialog: the page behind it (search included) cannot be used meanwhile.
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.queryByLabelText('Role')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Username'), 'bea')
    await userEvent.type(screen.getByLabelText('Display name'), 'Bea Example')
    await userEvent.type(screen.getByLabelText('Email (optional)'), 'bea@example.test')
    await userEvent.type(screen.getByLabelText('Temporary password'), 'temporary password')
    await userEvent.click(screen.getByRole('button', { name: 'Create user' }))

    expect(await screen.findByText('Created bea.')).toBeInTheDocument()
    expect(await screen.findByRole('row', { name: /Bea Example/ })).toBeInTheDocument()
    expect(createdBody).toEqual({
      username: 'bea',
      displayName: 'Bea Example',
      email: 'bea@example.test',
      role: 'USER',
      sendSetupLink: false,
      temporaryPassword: 'temporary password',
    })
    expect(csrfHeader).toBe('test-token')
    await waitFor(() => expect(screen.queryByLabelText('Temporary password')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Search' })).toBeEnabled()
  })

  it('shows a create error without discarding the entered values', async () => {
    let body: unknown
    renderUsers({
      '/api/v1/admin/users': async (request) => {
        if (request.method === 'GET') return userPage([])
        body = await request.json()
        return errorResponse(409, 'USERNAME_EXISTS', 'That username is already in use')
      },
    }, 'SUPER_ADMIN')

    await screen.findByText('No users found.')
    await userEvent.click(screen.getByRole('button', { name: 'Add user' }))
    await userEvent.type(screen.getByLabelText('Username'), 'alex')
    await userEvent.type(screen.getByLabelText('Display name'), 'Alex')
    await userEvent.selectOptions(within(screen.getByRole('dialog')).getByLabelText('Role'), 'ADMIN')
    await userEvent.type(screen.getByLabelText('Temporary password'), 'temporary password')
    await userEvent.click(screen.getByRole('button', { name: 'Create user' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('That username is already in use')
    expect(within(alert).getByRole('button', { name: 'Copy reference test' })).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveValue('alex')
    expect(within(screen.getByRole('dialog')).getByLabelText('Role')).toHaveValue('ADMIN')
    expect(screen.getByLabelText('Temporary password')).toHaveValue('temporary password')
    expect(body).toMatchObject({ role: 'ADMIN' })
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add user' })).toHaveFocus())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('prevents changes or repeat submissions while a user is being created', async () => {
    let finish: (result: ReturnType<typeof envelope>) => void = () => {
      throw new Error('Pending request was not started')
    }
    const pending = new Promise<ReturnType<typeof envelope>>((resolve) => {
      finish = resolve
    })
    renderUsers({
      '/api/v1/admin/users': (request) => request.method === 'GET' ? userPage([]) : pending,
    })

    await screen.findByText('No users found.')
    await userEvent.click(screen.getByRole('button', { name: 'Add user' }))
    await userEvent.type(screen.getByLabelText('Username'), 'bea')
    await userEvent.type(screen.getByLabelText('Display name'), 'Bea')
    await userEvent.type(screen.getByLabelText('Temporary password'), 'temporary password')
    await userEvent.click(screen.getByRole('button', { name: 'Create user' }))

    expect(screen.getByLabelText('Username')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    await act(async () => {
      finish(envelope({ ...user, username: 'bea' }))
      await pending
    })
    expect(await screen.findByText('Created bea.')).toBeInTheDocument()
  })

  it('edits account details, role and active status', async () => {
    let body: unknown
    let current = user
    renderUsers({
      '/api/v1/admin/users': () => userPage([current]),
      '/api/v1/admin/users/2': async (request) => {
        body = await request.json()
        current = { ...current, displayName: 'Updated Name', email: null, role: 'ADMIN', isActive: false }
        return envelope(current)
      },
    }, 'SUPER_ADMIN')

    await userEvent.click(await screen.findByRole('button', { name: 'Edit alex' }))
    await userEvent.clear(screen.getByLabelText('Display name'))
    await userEvent.type(screen.getByLabelText('Display name'), 'Updated Name')
    await userEvent.clear(screen.getByLabelText('Email (optional)'))
    await userEvent.selectOptions(within(screen.getByRole('dialog')).getByLabelText('Role'), 'ADMIN')
    await userEvent.click(screen.getByLabelText('Account active'))
    expect(screen.getByText('Deactivating an account signs out all of its sessions.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Updated alex.')).toBeInTheDocument()
    expect(await screen.findByRole('row', { name: /Updated Name/ })).toHaveTextContent('Inactive')
    expect(body).toEqual({ displayName: 'Updated Name', email: null, role: 'ADMIN', isActive: false })
  })

  it('unlocks an account and resets its password through the API', async () => {
    document.cookie = 'test_csrf=test-token; Path=/'
    let current: ManagedUser = { ...user, lockedUntil: '2030-01-01T00:00:00Z' }
    let unlockHeader: string | null = null
    let resetBody: unknown
    renderUsers({
      '/api/v1/admin/users': () => userPage([current]),
      '/api/v1/admin/users/2/unlock': (request) => {
        unlockHeader = request.headers.get('X-CSRF-Token')
        current = { ...current, lockedUntil: null }
        return envelope(current)
      },
      '/api/v1/admin/users/2/reset-password': async (request) => {
        resetBody = await request.json()
        current = { ...current, mustChangePassword: true }
        return envelope(current)
      },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Unlock alex' }))
    expect(await screen.findByText('Unlocked alex.')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Reset password for alex' }))
    expect(screen.getByText(/This signs out all of the user's sessions/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Temporary password'), 'new temporary password')
    await userEvent.click(screen.getByRole('button', { name: 'Reset password' }))

    expect(await screen.findByText('Password reset for alex.')).toBeInTheDocument()
    expect(await screen.findByRole('row', { name: /Alex Example/ })).toHaveTextContent('Password change required')
    expect(unlockHeader).toBe('test-token')
    expect(resetBody).toEqual({ sendLink: false, temporaryPassword: 'new temporary password' })
  })

  it('shows password policy errors without claiming a reset succeeded', async () => {
    renderUsers({
      '/api/v1/admin/users': userPage([user]),
      '/api/v1/admin/users/2/reset-password': errorResponse(
        400,
        'PASSWORD_POLICY',
        'The new password must be at least 12 characters',
      ),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Reset password for alex' }))
    await userEvent.type(screen.getByLabelText('Temporary password'), 'short')
    await userEvent.click(screen.getByRole('button', { name: 'Reset password' }))

    const field = screen.getByLabelText('Temporary password')
    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'))
    expect(field).toHaveAccessibleDescription('The new password must be at least 12 characters')
    expect(field).toHaveFocus()
    expect(field).toHaveValue('short')
    expect(screen.queryByText('Password reset for alex.')).not.toBeInTheDocument()
  })

  it('locks the role and active controls when a superadmin edits their own account', async () => {
    let body: unknown
    let meCalls = 0
    const self: ManagedUser = { ...user, id: 1, username: 'alice', role: 'SUPER_ADMIN' }
    renderUsers({
      '/api/v1/auth/me': () => {
        meCalls += 1
        return envelope(testUser({ role: 'SUPER_ADMIN' }))
      },
      '/api/v1/admin/users': userPage([self]),
      '/api/v1/admin/users/1': async (request) => {
        body = await request.json()
        return envelope({ ...self, displayName: 'Alice Renamed' })
      },
    }, 'SUPER_ADMIN')

    await userEvent.click(await screen.findByRole('button', { name: 'Edit alice' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Role')).toBeDisabled()
    expect(within(dialog).getByLabelText('Account active')).toBeDisabled()
    expect(within(dialog).getByText(/cannot change your own role/)).toBeInTheDocument()
    expect(within(dialog).getByText(/cannot deactivate it/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /Delete user/ })).not.toBeInTheDocument()

    const callsBefore = meCalls
    await userEvent.clear(within(dialog).getByLabelText('Display name'))
    await userEvent.type(within(dialog).getByLabelText('Display name'), 'Alice Renamed')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Updated alice.')).toBeInTheDocument()
    // Unchanged role and active status are allowed by the contract.
    expect(body).toEqual({ displayName: 'Alice Renamed', email: 'alex@example.test', role: 'SUPER_ADMIN', isActive: true })
    // Saving your own account refreshes the signed-in identity.
    await waitFor(() => expect(meCalls).toBeGreaterThan(callsBefore))
  })

  it('signs out an administrator who resets their own password', async () => {
    let revoked = false
    const self: ManagedUser = { ...user, id: 1, username: 'alice', role: 'SUPER_ADMIN' }
    renderUsers({
      '/api/v1/auth/me': () =>
        revoked ? errorResponse(401, 'NOT_AUTHENTICATED') : envelope(testUser({ role: 'SUPER_ADMIN' })),
      '/api/v1/admin/users': userPage([self]),
      '/api/v1/admin/users/1/reset-password': () => {
        revoked = true
        return envelope({ ...self, mustChangePassword: true })
      },
    }, 'SUPER_ADMIN')

    await userEvent.click(await screen.findByRole('button', { name: 'Reset password for alice' }))
    await userEvent.type(screen.getByLabelText('Temporary password'), 'new temporary password')
    await userEvent.click(screen.getByRole('button', { name: 'Reset password' }))

    expect(await screen.findByRole('heading', { name: SIGN_IN_HEADING })).toBeInTheDocument()
    await waitFor(() => expect(window.location.pathname).toBe('/login'))
  })
})
