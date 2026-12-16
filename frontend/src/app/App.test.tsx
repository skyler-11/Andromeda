import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { FrontendModule } from '@/platform/registry/registry'
import { continueToSignIn, findSignedOutHome, signOutFromAccountMenu } from '@/test/account'
import { envelope, errorResponse, HOME_HEADING, metaEnvelope, stubApi, testUser } from '@/test/api'

import { App } from './App'

const demoModule: FrontendModule = {
  name: 'demo',
  nav: [{ label: 'Demo', path: '/demo' }],
  routes: [{ path: 'demo', element: <p>Demo page</p> }],
}

const signedIn = (modules: string[] = []) => ({
  '/api/v1/meta': { body: metaEnvelope(modules) },
  '/api/v1/auth/me': envelope(testUser()),
})

const signedOut = {
  '/api/v1/meta': { body: metaEnvelope() },
  '/api/v1/auth/me': errorResponse(401, 'NOT_AUTHENTICATED'),
}

describe('App', () => {
  it('renders the shell with the backend-provided app name', async () => {
    stubApi(signedIn())

    render(<App catalog={[demoModule]} />)

    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Test App' })).toHaveAttribute('href', '/')
    expect(screen.getByText('Enabled modules').nextElementSibling).toHaveTextContent('None')
    expect(screen.queryByRole('link', { name: 'Demo' })).not.toBeInTheDocument()
  })

  it('shows navigation and routes only for modules the backend enables', async () => {
    stubApi(signedIn(['demo']))
    window.history.pushState({}, '', '/demo')

    render(<App catalog={[demoModule]} />)

    expect(await screen.findByText('Demo page')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Demo' })).toHaveAttribute('href', '/demo')
  })

  it('does not route to a disabled module', async () => {
    stubApi(signedIn())
    window.history.pushState({}, '', '/demo')

    render(<App catalog={[demoModule]} />)

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('shows a startup error when metadata cannot be loaded', async () => {
    stubApi({ '/api/v1/meta': errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong') })

    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
  })
})

describe('Authentication', () => {
  it('sends signed-out users to sign in, then back to the page they wanted', async () => {
    stubApi({ ...signedOut, '/api/v1/auth/login': envelope(testUser()) })
    window.history.pushState({}, '', '/demo')

    render(<App catalog={[demoModule]} />)
    await userEvent.type(await screen.findByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/demo')
    expect(screen.getByRole('button', { name: 'Alice Doe' })).toBeInTheDocument()
  })

  it('shows the server message when sign-in fails', async () => {
    window.history.pushState({}, '', '/login')
    stubApi({
      ...signedOut,
      '/api/v1/auth/login': errorResponse(401, 'INVALID_CREDENTIALS', 'The username or password is incorrect'),
    })

    render(<App />)
    await userEvent.type(await screen.findByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'wrong')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The username or password is incorrect')
    expect(window.location.pathname).toBe('/login')
  })

  it('requires a pending password change before showing the app', async () => {
    stubApi({
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': envelope(testUser({ mustChangePassword: true })),
      '/api/v1/auth/password': envelope(testUser()),
    })

    render(<App />)
    await userEvent.type(await screen.findByLabelText('Current password'), 'temporary password')
    await userEvent.type(screen.getByLabelText('New password'), 'a new long password')
    await userEvent.type(screen.getByLabelText('Repeat new password'), 'a new long password')
    expect(screen.queryByRole('heading', { name: HOME_HEADING })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }))

    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
  })

  it('rejects mismatched new passwords without calling the server', async () => {
    const fetchMock = stubApi({
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': envelope(testUser({ mustChangePassword: true })),
    })

    render(<App />)
    await userEvent.type(await screen.findByLabelText('Current password'), 'temporary password')
    await userEvent.type(screen.getByLabelText('New password'), 'a new long password')
    await userEvent.type(screen.getByLabelText('Repeat new password'), 'something else entirely')
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The new passwords do not match.')
    expect(fetchMock.mock.calls.some(([request]) => request.url.endsWith('/auth/password'))).toBe(false)
  })

  it('signs out to the signed-out home: the landing page when the app has one, else sign-in', async () => {
    stubApi({ ...signedIn(), '/api/v1/auth/logout': envelope(null) })

    render(<App />)
    await signOutFromAccountMenu()

    expect(await findSignedOutHome()).toBeInTheDocument()
    await continueToSignIn()
    expect(screen.getByText('Sign in to Test App')).toBeInTheDocument()
  })
})
