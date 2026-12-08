import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { envelope, errorResponse, metaEnvelope, stubApi, testUser } from '@/test/api'

import { App } from './App'

const INSPECT = '/api/v1/auth/password-link/inspect'
const COMPLETE = '/api/v1/auth/password-link/complete'
const GOOD_PASSWORD = 'a long new password'

type Route = Parameters<typeof stubApi>[0][string]

function openLink(routes: Record<string, Route>, { hash = '#token=secret-token', signedIn = false } = {}) {
  window.history.pushState({}, '', `/set-password${hash}`)
  const fetchMock = stubApi({
    '/api/v1/meta': { body: metaEnvelope() },
    '/api/v1/auth/me': signedIn ? envelope(testUser()) : errorResponse(401, 'NOT_AUTHENTICATED'),
    [INSPECT]: envelope({ username: 'alice', displayName: 'Alice Doe' }, 'The link is valid'),
    ...routes,
  })
  render(<App />)
  return { fetchMock }
}

const callsTo = (fetchMock: ReturnType<typeof stubApi>, path: string) =>
  fetchMock.mock.calls.map(([request]) => request).filter((request) => new URL(request.url).pathname === path)

async function fillPasswords(password: string, repeat = password) {
  await userEvent.type(await screen.findByLabelText('New password'), password)
  await userEvent.type(screen.getByLabelText('Repeat new password'), repeat)
  await userEvent.click(screen.getByRole('button', { name: 'Set password' }))
}

afterEach(() => {
  document.cookie = 'test_csrf=; Max-Age=0; Path=/'
})

describe('set-password page', () => {
  it('checks the link, clears it from the address bar and sets the password', async () => {
    document.cookie = 'test_csrf=session-token; Path=/'
    let completeBody: unknown
    const { fetchMock } = openLink({
      [COMPLETE]: async (request) => {
        completeBody = await request.json()
        return { body: { status: 'success', code: 200, message: 'Password set. You can now sign in' } }
      },
    })

    expect(await screen.findByText('Set a password for Alice Doe (alice)')).toBeInTheDocument()
    expect(window.location.hash).toBe('')
    expect(window.location.pathname).toBe('/set-password')
    const [inspect] = callsTo(fetchMock, INSPECT)
    expect(inspect?.method).toBe('POST')
    expect(inspect?.url).not.toContain('secret-token')
    expect(await inspect?.clone().json()).toEqual({ token: 'secret-token' })
    expect(inspect?.headers.get('X-CSRF-Token')).toBeNull()

    await fillPasswords(GOOD_PASSWORD)

    expect(await screen.findByRole('heading', { name: 'Password set' })).toBeInTheDocument()
    expect(screen.getByText('Password set. You can now sign in')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(completeBody).toEqual({ token: 'secret-token', newPassword: GOOD_PASSWORD })
    expect(callsTo(fetchMock, COMPLETE)[0]?.headers.get('X-CSRF-Token')).toBeNull()
  })

  it('explains an invalid or expired link and offers no form', async () => {
    openLink({ [INSPECT]: errorResponse(400, 'PASSWORD_LINK_INVALID', 'This link is invalid or has expired') })

    expect(await screen.findByRole('heading', { name: 'This link cannot be used' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Ask an administrator to send a new one.')
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument()
    expect(window.location.hash).toBe('')
  })

  it('treats a malformed token (a server validation error) as an invalid link', async () => {
    openLink({ [INSPECT]: errorResponse(422, 'VALIDATION_FAILED', 'The request is invalid') }, { hash: '#token=bogus' })

    expect(await screen.findByRole('heading', { name: 'This link cannot be used' })).toBeInTheDocument()
    expect(screen.queryByText('The request is invalid')).not.toBeInTheDocument()
  })

  it('treats a missing token as an invalid link without calling the server', async () => {
    const { fetchMock } = openLink({}, { hash: '' })

    expect(await screen.findByRole('heading', { name: 'This link cannot be used' })).toBeInTheDocument()
    expect(callsTo(fetchMock, INSPECT)).toHaveLength(0)
  })

  it('checks length and matching passwords before calling the server', async () => {
    const { fetchMock } = openLink({})

    await fillPasswords('short')
    expect(screen.getByLabelText('New password')).toHaveAccessibleDescription(/Use at least 12 characters/)

    await userEvent.clear(screen.getByLabelText('New password'))
    await userEvent.clear(screen.getByLabelText('Repeat new password'))
    await fillPasswords(GOOD_PASSWORD, 'something different')
    const repeat = screen.getByLabelText('Repeat new password')
    expect(repeat).toHaveAttribute('aria-invalid', 'true')
    expect(repeat).toHaveAccessibleDescription('The passwords do not match.')
    expect(callsTo(fetchMock, COMPLETE)).toHaveLength(0)
  })

  it('shows the server password policy on the field', async () => {
    openLink({ [COMPLETE]: errorResponse(400, 'PASSWORD_POLICY', 'The new password must be at least 16 characters') })

    await fillPasswords(GOOD_PASSWORD)
    await waitFor(() =>
      expect(screen.getByLabelText('New password')).toHaveAccessibleDescription(/must be at least 16 characters/),
    )
  })

  it('checks a new link opened in the same tab, where only the fragment changes', async () => {
    const { fetchMock } = openLink({
      [INSPECT]: async (request) => {
        const { token } = (await request.json()) as { token: string }
        return token === 'second-token'
          ? envelope({ username: 'bea', displayName: 'Bea Novak' })
          : errorResponse(400, 'PASSWORD_LINK_INVALID', 'invalid')
      },
    })
    expect(await screen.findByRole('heading', { name: 'This link cannot be used' })).toBeInTheDocument()

    act(() => {
      window.history.pushState({}, '', '/set-password#token=second-token')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(await screen.findByText('Set a password for Bea Novak (bea)')).toBeInTheDocument()
    expect(callsTo(fetchMock, INSPECT)).toHaveLength(2)
    await waitFor(() => expect(window.location.hash).toBe(''))
  })

  it('works for a signed-in user without redirecting to the app', async () => {
    openLink({}, { signedIn: true })

    expect(await screen.findByText('Set a password for Alice Doe (alice)')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/set-password')
  })
})
