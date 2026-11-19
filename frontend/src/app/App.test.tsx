import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { FrontendModule } from '@/platform/registry/registry'
import { metaEnvelope, stubApi } from '@/test/api'

import { App } from './App'

const demoModule: FrontendModule = {
  name: 'demo',
  nav: [{ label: 'Demo', path: '/demo' }],
  routes: [{ path: 'demo', element: <p>Demo page</p> }],
}

describe('App', () => {
  it('renders the shell with the backend-provided app name', async () => {
    stubApi({ '/api/v1/meta': { body: metaEnvelope() } })

    render(<App catalog={[demoModule]} />)

    expect(await screen.findByRole('heading', { name: 'Test App' })).toBeInTheDocument()
    expect(screen.getByText('No optional modules are enabled.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Demo' })).not.toBeInTheDocument()
  })

  it('shows navigation and routes only for modules the backend enables', async () => {
    stubApi({ '/api/v1/meta': { body: metaEnvelope(['demo']) } })
    window.history.pushState({}, '', '/demo')

    render(<App catalog={[demoModule]} />)

    expect(await screen.findByText('Demo page')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Demo' })).toHaveAttribute('href', '/demo')
  })

  it('does not route to a disabled module', async () => {
    stubApi({ '/api/v1/meta': { body: metaEnvelope() } })
    window.history.pushState({}, '', '/demo')

    render(<App catalog={[demoModule]} />)

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('shows a startup error when metadata cannot be loaded', async () => {
    stubApi({
      '/api/v1/meta': {
        status: 503,
        body: {
          status: 'error',
          code: 503,
          message: 'Service is not ready',
          error: { type: 'AppError', title: 'Service Unavailable', errorCode: 'NOT_READY' },
        },
      },
    })

    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Service is not ready')
  })
})
