import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { auditModule } from '@/modules/audit'
import { emailModule } from '@/modules/email'
import type { Role } from '@/platform/auth/auth.api'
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

describe('Control Center', () => {
  function renderAdmin(path: string, role: Role, modules: string[] = [], layout: 'sidebar' | 'top' = 'sidebar') {
    window.history.pushState({}, '', path)
    const fetchMock = stubApi({
      '/api/v1/meta': { body: metaEnvelope(modules) },
      '/api/v1/auth/me': envelope(testUser({
        role,
        preferences: { theme: 'dark', accent: null, customAccent: null, layout, density: 'comfortable' },
      })),
      '/api/v1/admin/users': envelope({ items: [], page: 1, pageSize: 25, total: 0, totalPages: 0 }),
      '/api/v1/admin/logs': envelope({ available: true, file: 'andromeda.log', entries: [] }),
    })
    render(<App catalog={[auditModule, emailModule]} />)
    return fetchMock
  }

  it.each<Role>(['ADMIN', 'SUPER_ADMIN'])('shows one shell entry and role-appropriate sections to %s', async (role) => {
    renderAdmin('/admin', role, ['audit', 'email'])
    expect(await screen.findByRole('heading', { name: 'Control Center' })).toBeInTheDocument()
    const mainNav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(mainNav).getByRole('link', { name: 'Control Center' })).toHaveAttribute('href', '/admin')
    expect(within(mainNav).queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
    expect(within(mainNav).queryByRole('link', { name: 'Audit log' })).not.toBeInTheDocument()
    const sections = screen.getByRole('navigation', { name: 'Control Center sections' })
    for (const name of ['Users', 'Audit log', 'Email']) {
      expect(within(sections).getByRole('link', { name })).toBeInTheDocument()
    }
    expect(within(sections).queryByRole('button', { name: 'System health' }) !== null).toBe(role === 'SUPER_ADMIN')
    await userEvent.click(within(sections).getByRole('link', { name: 'Users' }))
    expect(await screen.findByRole('heading', { name: 'User management' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/admin/users')
    expect(document.title).toBe('Users · Test App')
  })

  it('hides disabled modules and does not register their old routes', async () => {
    renderAdmin('/admin', 'ADMIN')
    expect(await screen.findByRole('heading', { name: 'Control Center' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Audit log' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Email' })).not.toBeInTheDocument()
  })

  it('does not route to a disabled administration module', async () => {
    renderAdmin('/admin/audit', 'ADMIN')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it.each([
    ['/admin/audit', 'audit', 'Audit log'],
    ['/admin/email', 'email', 'Email'],
  ])('opens the existing %s route when its module is enabled', async (path, module, title) => {
    renderAdmin(path, 'ADMIN', [module])
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Control Center sections' })).getByRole('link', { name: title })).toHaveAttribute('aria-current', 'page')
  })

  it('denies ordinary users and keeps System Health restricted to super administrators', async () => {
    const fetchMock = renderAdmin('/admin/system?tab=logs&requestId=req-42', 'ADMIN')
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([request]) => new URL(request.url).pathname === '/api/v1/admin/logs')).toBe(false)
  })

  it('denies ordinary users access to the Control Center', async () => {
    renderAdmin('/admin', 'USER')
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Control Center' })).not.toBeInTheDocument()
  })

  it('keeps the existing module route guard for ordinary users', async () => {
    const fetchMock = renderAdmin('/admin/audit', 'USER', ['audit'])
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Control Center sections' })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([request]) => new URL(request.url).pathname.startsWith('/api/v1/admin/audit'))).toBe(false)
  })

  it('keeps a contributed administration detail route in the Control Center', async () => {
    const module: FrontendModule = {
      name: 'admin-demo',
      nav: [{ label: 'Demo administration', path: '/admin/demo', section: 'admin', minRole: 'ADMIN' }],
      routes: [{ path: 'admin/demo/:id', element: <h1>Demo details</h1> }],
    }
    window.history.pushState({}, '', '/admin/demo/42')
    stubApi({
      '/api/v1/meta': { body: metaEnvelope(['admin-demo']) },
      '/api/v1/auth/me': envelope(testUser({ role: 'ADMIN' })),
    })
    render(<App catalog={[module]} />)
    expect(await screen.findByRole('heading', { name: 'Demo details' })).toBeInTheDocument()
    expect(screen.getByRole('main', { name: 'Administration content' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Control Center sections' })).getByRole('link', { name: 'Demo administration' })).toHaveAttribute('aria-current', 'page')
  })

  it('respects top-bar navigation while showing the Control Center sections', async () => {
    renderAdmin('/admin', 'SUPER_ADMIN', [], 'top')
    expect(await screen.findByRole('heading', { name: 'Control Center' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Collapse sidebar' })).not.toBeInTheDocument()
    const sections = screen.getByRole('navigation', { name: 'Control Center sections' })
    const system = within(sections).getByRole('button', { name: 'System health' })
    expect(system).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(system)
    expect(system).toHaveAttribute('aria-expanded', 'true')
    expect(within(sections).getByRole('link', { name: 'Maintenance' })).toHaveAttribute('href', '/admin/system?tab=maintenance')
    expect(within(sections).getByRole('link', { name: 'Health checks' })).toHaveAttribute('href', '/admin/system?tab=health')
    await userEvent.click(system)
    expect(within(sections).queryByRole('link', { name: 'Maintenance' })).not.toBeInTheDocument()
  })

  it('keeps Control Center sections available in the mobile drawer', async () => {
    renderAdmin('/admin', 'SUPER_ADMIN')
    await screen.findByRole('heading', { name: 'Control Center' })
    await userEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    const drawer = await screen.findByRole('dialog', { name: 'Test App' })
    await userEvent.click(within(drawer).getByRole('button', { name: 'System health' }))
    await userEvent.click(within(drawer).getByRole('link', { name: 'Logs' }))
    expect(await screen.findByRole('searchbox', { name: 'Request ID' })).toBeInTheDocument()
    expect(window.location.search).toBe('?tab=logs')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('preserves System Health log deep links and their query parameters', async () => {
    const fetchMock = renderAdmin('/admin/system?tab=logs&requestId=req-42', 'SUPER_ADMIN')
    expect(await screen.findByRole('searchbox', { name: 'Request ID' })).toHaveValue('req-42')
    expect(within(screen.getByRole('navigation', { name: 'Control Center sections' })).getByRole('button', { name: 'System health' })).toHaveAttribute('aria-expanded', 'true')
    expect(within(screen.getByRole('navigation', { name: 'Control Center sections' })).getByRole('link', { name: 'Logs' })).toHaveAttribute('aria-current', 'page')
    await waitFor(() => expect(fetchMock.mock.calls.some(([request]) => {
      const url = new URL(request.url)
      return url.pathname === '/api/v1/admin/logs' && url.searchParams.get('requestId') === 'req-42'
    })).toBe(true))
    expect(window.location.search).toBe('?tab=logs&requestId=req-42')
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
