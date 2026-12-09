import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { errorResponse, metaEnvelope, SIGN_IN_HEADING, stubApi } from '@/test/api'

import { App } from './App'
import { AUTH_PANEL } from './brand'

type Route = Parameters<typeof stubApi>[0][string]

function openSignIn(login: Route, maintenance = { enabled: false, message: null as string | null, since: null }) {
  window.history.pushState({}, '', '/login')
  return stubApi({
    '/api/v1/meta': { body: metaEnvelope([], { maintenance }) },
    '/api/v1/auth/me': errorResponse(401, 'NOT_AUTHENTICATED'),
    '/api/v1/auth/login': login,
  })
}

async function submit(user: Pick<ReturnType<typeof userEvent.setup>, 'type' | 'click'> = userEvent) {
  await user.type(await screen.findByLabelText('Username'), 'alice')
  await user.type(screen.getByLabelText('Password'), 'some password')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

afterEach(() => {
  vi.useRealTimers()
})

describe('sign-in page', () => {
  it('welcomes back, names the app and shows it on the brand panel with its tagline', async () => {
    openSignIn(errorResponse(401, 'INVALID_CREDENTIALS'))
    render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: SIGN_IN_HEADING })).toBeInTheDocument()
    expect(screen.getByText('Sign in to Test App')).toBeInTheDocument()
    expect(screen.getByText('Use the account your administrator gave you.')).toBeInTheDocument()
    const panel = screen.getByRole('banner')
    expect(within(panel).getByText('Test App')).toBeInTheDocument()
    expect(within(panel).getByText(AUTH_PANEL.tagline ?? '')).toBeInTheDocument()
    // The form is the page's main content, beside the panel.
    expect(within(screen.getByRole('main')).getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('counts down on the button while rate limited, then lets the user try again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    let attempts = 0
    openSignIn(() => {
      attempts += 1
      return { ...errorResponse(429, 'RATE_LIMITED', 'Too many requests'), headers: { 'Retry-After': '3' } }
    })
    render(<App />)
    await submit(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests. Try again in 3 seconds.')
    const button = screen.getByRole('button', { name: 'Try again in 3 s' })
    expect(button).toBeDisabled()
    await act(async () => vi.advanceTimersByTime(1000))
    expect(screen.getByRole('button', { name: 'Try again in 2 s' })).toBeDisabled()
    // Enter in a field does not send while the wait lasts.
    await user.type(screen.getByLabelText('Password'), '{Enter}')
    expect(attempts).toBe(1)

    await act(async () => vi.advanceTimersByTime(2500))
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('shakes the form gently after a wrong password and selects the password to retype', async () => {
    openSignIn(errorResponse(401, 'INVALID_CREDENTIALS', 'The username or password is incorrect'))
    render(<App />)
    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent('The username or password is incorrect')
    const form = screen.getByLabelText('Password').closest('form') as HTMLFormElement
    expect(form).toHaveAttribute('data-shake', 'true')
    // Reduced motion: the animation class only applies where motion is welcome.
    expect(form.className).toContain('motion-safe:animate-shake')
    expect(screen.getByLabelText('Password')).toHaveFocus()
  })

  it('shows the reference of a refused sign-in so the user can quote it', async () => {
    openSignIn({ ...errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong on our side'), body: { ...errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong on our side').body, requestId: 'req-7f3a91c2d4e5' } })
    render(<App />)
    await submit()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong on our side')
    expect(alert).toHaveTextContent(/Reference:\s*req-7f3a…/)
    expect(within(alert).getByRole('button', { name: 'Copy reference req-7f3a91c2d4e5' })).toBeInTheDocument()
  })

  it('shows maintenance as a calm notice with the administrator\u2019s message', async () => {
    openSignIn(errorResponse(401, 'INVALID_CREDENTIALS'), { enabled: true, message: 'Back at 18:00', since: null })
    render(<App />)

    const notice = (await screen.findByText('Maintenance in progress. Only administrators can sign in.')).closest('div.rounded-md') as HTMLElement
    expect(notice).toHaveTextContent('Back at 18:00')
    // A 4% status wash with a status hairline, not a filled block.
    expect(notice.className).toContain('bg-warning-wash')
    expect(notice.className).toContain('border-warning-line')
    expect(notice).not.toHaveAttribute('role', 'alert')
  })
})
