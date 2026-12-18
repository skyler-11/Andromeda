import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import type { ManagedUser } from '@/platform/users/users.api'
import { envelope, errorResponse, metaEnvelope, stubApi, testUser } from '@/test/api'
import { openUserAction } from '@/test/userActions'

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

const page = (items: ManagedUser[]) => envelope({ items, page: 1, pageSize: 25, total: items.length, totalPages: 1 })

function renderUsers(routes: Parameters<typeof stubApi>[0], passwordLinks = true) {
  window.history.pushState({}, '', '/admin/users')
  const fetchMock = stubApi({
    '/api/v1/meta': { body: metaEnvelope([], { passwordLinks }) },
    '/api/v1/auth/me': envelope(testUser({ role: 'ADMIN' })),
    ...routes,
  })
  render(<App />)
  return fetchMock
}

const posted = (fetchMock: ReturnType<typeof stubApi>, path: string) =>
  fetchMock.mock.calls.filter(([request]) => request.method === 'POST' && new URL(request.url).pathname === path)

afterEach(() => {
  document.cookie = 'test_csrf=; Max-Age=0; Path=/'
})

describe('set-password links when adding a user', () => {
  it('offers only a temporary password when the server cannot send links', async () => {
    renderUsers({ '/api/v1/admin/users': page([]) }, false)
    await userEvent.click(await screen.findByRole('button', { name: 'Add user' }))

    expect(screen.queryByRole('group', { name: 'How will the user get their password?' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Temporary password')).toBeInTheDocument()
    expect(screen.getByLabelText('Email (optional)')).toBeInTheDocument()
  })

  it('emails a link by default, requiring an address, and shows the server message', async () => {
    let body: unknown
    const fetchMock = renderUsers({
      '/api/v1/admin/users': async (request) => {
        if (request.method === 'GET') return page([])
        body = await request.json()
        return { ...envelope(user, 'User created; a set-password link was emailed to them'), status: 201 }
      },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Add user' }))
    expect(screen.getByRole('radio', { name: 'Email a set-password link' })).toBeChecked()
    expect(screen.queryByLabelText('Temporary password')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Username'), 'alex')
    await userEvent.type(screen.getByLabelText('Display name'), 'Alex Example')
    const email = screen.getByRole('textbox', { name: 'Email' })
    expect(email).toBeRequired()
    // Blank addresses get past the browser's own check, so the form checks them too.
    await userEvent.type(email, '   ')
    await userEvent.click(screen.getByRole('button', { name: 'Create user' }))

    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveAccessibleDescription('Enter an email address to send the link.')
    expect(email).toHaveFocus()
    expect(posted(fetchMock, '/api/v1/admin/users')).toHaveLength(0)

    await userEvent.clear(email)
    await userEvent.type(email, 'alex@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Create user' }))
    expect(await screen.findByText('User created; a set-password link was emailed to them')).toBeInTheDocument()
    expect(body).toEqual({
      username: 'alex',
      displayName: 'Alex Example',
      email: 'alex@example.test',
      role: 'USER',
      sendSetupLink: true,
    })
  })

  it('can still set a temporary password, and shows server link errors on the choice', async () => {
    let body: unknown
    renderUsers({
      '/api/v1/admin/users': async (request) => {
        if (request.method === 'GET') return page([])
        body = await request.json()
        return errorResponse(400, 'PASSWORD_LINK_UNAVAILABLE', 'Emailed links need the email module')
      },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Add user' }))
    await userEvent.type(screen.getByLabelText('Username'), 'alex')
    await userEvent.type(screen.getByLabelText('Display name'), 'Alex Example')
    await userEvent.type(screen.getByLabelText('Email'), 'alex@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Create user' }))

    const choice = screen.getByRole('group', { name: 'How will the user get their password?' })
    await waitFor(() => expect(choice).toHaveAccessibleDescription('Emailed links need the email module'))
    expect(body).toMatchObject({ sendSetupLink: true })

    await userEvent.click(within(choice).getByRole('radio', { name: 'Set a temporary password' }))
    await userEvent.type(screen.getByLabelText('Temporary password'), 'temporary password')
    await userEvent.click(screen.getByRole('button', { name: 'Create user' }))
    await waitFor(() => expect(body).toMatchObject({ sendSetupLink: false, temporaryPassword: 'temporary password' }))
  })
})

describe('set-password links when resetting a password', () => {
  it('emails a reset link by default and confirms with the server message', async () => {
    let body: unknown
    renderUsers({
      '/api/v1/admin/users': page([user]),
      '/api/v1/admin/users/2/reset-password': async (request) => {
        body = await request.json()
        return envelope(user, 'A set-password link was emailed to the user')
      },
    })
    await openUserAction('alex', 'Reset password for alex')
    expect(screen.getByRole('radio', { name: 'Email a reset link' })).toBeChecked()
    expect(screen.getByText(/current password keeps working until the link is used/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send link' }))

    expect(await screen.findByText('A set-password link was emailed to the user')).toBeInTheDocument()
    expect(body).toEqual({ sendLink: true })
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Reset password for alex' })).not.toBeInTheDocument())
  })

  it('shows a missing email address on the link choice', async () => {
    renderUsers({
      '/api/v1/admin/users': page([{ ...user, email: null }]),
      '/api/v1/admin/users/2/reset-password': errorResponse(400, 'USER_EMAIL_REQUIRED', 'The user needs an email address to receive a link'),
    })
    await openUserAction('alex', 'Reset password for alex')
    await userEvent.click(screen.getByRole('button', { name: 'Send link' }))

    const choice = screen.getByRole('group', { name: 'How will the user get their password?' })
    await waitFor(() => expect(choice).toHaveAccessibleDescription('The user needs an email address to receive a link'))
    expect(screen.getByRole('heading', { name: 'Reset password for alex' })).toBeInTheDocument()
  })
})

describe('names with hidden characters', () => {
  it('shows the server refusal on the field it belongs to', async () => {
    const refused = errorResponse(422, 'VALIDATION_FAILED', 'The request is invalid')
    const details = [{ loc: ['body', 'displayName'], msg: 'Must not contain control characters', type: 'control_characters' }]
    renderUsers({
      '/api/v1/admin/users': page([user]),
      '/api/v1/admin/users/2': { ...refused, body: { ...refused.body, error: { ...refused.body.error, details } } },
    })
    await openUserAction('alex', 'Edit alex')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    const name = screen.getByLabelText('Display name')
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'))
    expect(name).toHaveAccessibleDescription('Remove line breaks, tabs and other hidden characters.')
    expect(name).toHaveFocus()
    expect(screen.queryByText('The request is invalid')).not.toBeInTheDocument()
  })
})

describe('lock status', () => {
  it('marks locked accounts and enables Unlock only for them', async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    renderUsers({
      '/api/v1/admin/users': page([
        { ...user, id: 2, username: 'admin-lock', displayName: 'Admin Lock', requiresUnlock: true },
        { ...user, id: 3, username: 'timed', displayName: 'Timed Lock', lockedUntil: future },
        { ...user, id: 4, username: 'expired', displayName: 'Expired Lock', lockedUntil: past },
      ]),
    })

    const adminLocked = await screen.findByRole('row', { name: /Admin Lock/ })
    expect(adminLocked).toHaveTextContent('Locked')
    expect(adminLocked).toHaveTextContent('Needs admin unlock')
    await userEvent.click(within(adminLocked).getByRole('button', { name: 'More actions for admin-lock' }))
    expect(screen.getByRole('menuitem', { name: 'Unlock admin-lock' })).not.toHaveAttribute('aria-disabled', 'true')
    await userEvent.keyboard('{Escape}')

    const timed = screen.getByRole('row', { name: /Timed Lock/ })
    expect(timed).toHaveTextContent('Locked')
    expect(timed).toHaveTextContent(/Lock until/)
    expect(timed).not.toHaveTextContent('Needs admin unlock')

    const expired = screen.getByRole('row', { name: /Expired Lock/ })
    expect(expired).not.toHaveTextContent('Locked')
    await userEvent.click(within(expired).getByRole('button', { name: 'More actions for expired' }))
    const unlock = screen.getByRole('menuitem', { name: /Unlock expired/ })
    expect(unlock).toHaveAttribute('aria-disabled', 'true')
    expect(unlock).toHaveTextContent('expired is not locked; there is nothing to unlock.')
    await userEvent.click(unlock)
    expect(screen.queryByText(/^Unlocked/)).not.toBeInTheDocument()
  })
})

describe('rate limits and locks on sign-in', () => {
  function signInWith(response: Parameters<typeof stubApi>[0][string]) {
    window.history.pushState({}, '', '/login')
    stubApi({
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': errorResponse(401, 'NOT_AUTHENTICATED'),
      '/api/v1/auth/login': response,
    })
    render(<App />)
  }

  async function submit() {
    await userEvent.type(await screen.findByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'some password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  }

  it('names the wait from Retry-After when rate limited, without retrying', async () => {
    let attempts = 0
    signInWith(() => {
      attempts += 1
      return { ...errorResponse(429, 'RATE_LIMITED', 'Too many requests. Wait a moment and try again'), headers: { 'Retry-After': '30' } }
    })
    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests. Try again in 30 seconds.')
    expect(attempts).toBe(1)
  })

  it('shows the server message for a locked account', async () => {
    signInWith({ ...errorResponse(423, 'ACCOUNT_LOCKED', 'This account is locked. Try again later or ask an administrator'), headers: { 'Retry-After': '600' } })
    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent('This account is locked. Try again later or ask an administrator')
  })
})
