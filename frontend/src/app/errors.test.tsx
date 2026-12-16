import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { PageErrorBoundary } from '@/platform/errors/PageErrorBoundary.view'
import type { FrontendModule } from '@/platform/registry/registry'
import { UiProvider } from '@/platform/ui'
import { envelope, HOME_HEADING, metaEnvelope, stubApi, testUser } from '@/test/api'

import { App } from './App'

function Broken(): never {
  throw new Error('render failure')
}

const brokenModule: FrontendModule = {
  name: 'broken',
  nav: [{ label: 'Broken', path: '/broken' }],
  routes: [{ path: 'broken', element: <Broken /> }],
}

function renderAt(path: string, role = 'USER') {
  window.history.pushState({}, '', path)
  const fetchMock = stubApi({
    '/api/v1/meta': { body: metaEnvelope(['broken']) },
    '/api/v1/auth/me': envelope(testUser({ role })),
  })
  render(<App catalog={[brokenModule]} />)
  return fetchMock
}

const sidebar = () => screen.getByRole('navigation', { name: 'Main' })

describe('error pages', () => {
  it('shows 404 inside the shell for unknown paths', async () => {
    renderAt('/no/such/page')

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    // The scene is decoration: hidden from assistive technology, the heading says it in words.
    expect(document.querySelector('svg[data-scene="lost"]')).toHaveAttribute('aria-hidden', 'true')
    expect(within(sidebar()).getByRole('link', { name: 'Home' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Go to the home page' }))
    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
  })

  it('shows 403 inside the shell when a user opens an administrator page', async () => {
    renderAt('/admin/users')

    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
    expect(screen.getByText('You do not have permission to view this page.')).toBeInTheDocument()
    expect(within(sidebar()).queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
  })

  it('contains a crashing page to a 500 view in the shell and recovers on navigation', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    renderAt('/broken')

    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    await userEvent.click(within(sidebar()).getByRole('link', { name: 'Home' }))
    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Something went wrong' })).not.toBeInTheDocument()
  })

  it('reports the crash once and shows its reference for support', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const fetchMock = renderAt('/broken')

    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    const reports = fetchMock.mock.calls.map(([request]) => request).filter((request) => new URL(request.url).pathname === '/api/v1/client-errors')
    // React retries a failed render once; it is still one crash and one report.
    expect(reports).toHaveLength(1)
    const reference = reports[0]?.headers.get('X-Request-ID') ?? ''
    expect(await reports[0]?.clone().json()).toMatchObject({ kind: 'render', message: 'render failure', path: '/broken', appVersion: '0.0.0' })
    expect(screen.getByText(/^Reference:/).parentElement).toHaveTextContent(reference.slice(0, 8))
    expect(screen.getByRole('button', { name: `Copy reference ${reference}` })).toBeInTheDocument()
  })

  it('keeps the shell usable and recovers a passing crash with Try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    let broken = true
    function Flaky() {
      if (broken) throw new Error('passing failure')
      return <h1>Flaky page</h1>
    }
    window.history.pushState({}, '', '/flaky')
    stubApi({ '/api/v1/meta': { body: metaEnvelope(['flaky']) }, '/api/v1/auth/me': envelope(testUser()) })
    render(<App catalog={[{ name: 'flaky', nav: [{ label: 'Flaky', path: '/flaky' }], routes: [{ path: 'flaky', element: <Flaky /> }] }]} />)

    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    expect(within(sidebar()).getByRole('link', { name: 'Flaky' })).toBeInTheDocument()
    broken = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Flaky page' })).toBeInTheDocument()
  })

  it('contains a crash on a page outside the shell to the framed error page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    stubApi({})
    render(
      <UiProvider>
        <RouterProvider
          router={createMemoryRouter([
            {
              path: '/login',
              element: (
                <PageErrorBoundary standalone>
                  <Broken />
                </PageErrorBoundary>
              ),
            },
          ], { initialEntries: ['/login'] })}
        />
      </UiProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    expect(screen.getByText(/^Reference:/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
