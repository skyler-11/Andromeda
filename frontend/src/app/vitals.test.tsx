import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FrontendModule } from '@/platform/registry/registry'
import { flushVitals, recordVital, resetWebVitals } from '@/platform/vitals/vitals'
import { continueToSignIn } from '@/test/account'
import { envelope, metaEnvelope, stubApi, testUser } from '@/test/api'

import { App } from './App'

const widget: FrontendModule = {
  name: 'widgets',
  nav: [{ label: 'Widgets', path: '/widgets/7' }],
  routes: [{ path: 'widgets/:widgetId', element: <h1>Widget</h1> }],
}

async function pageOfBeacon(beacon: ReturnType<typeof vi.fn>, call: number) {
  const [, blob] = beacon.mock.calls[call] as [string, Blob]
  return (JSON.parse(await blob.text()) as { items: { page: string }[] }).items[0]?.page
}

afterEach(() => resetWebVitals())

describe('Web Vitals pages', () => {
  it('are route patterns from the router, the signed-out pages included', async () => {
    const beacon = vi.fn(() => true)
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon })
    stubApi({
      '/api/v1/meta': { body: metaEnvelope(['widgets']) },
      '/api/v1/auth/me': envelope(testUser()),
      '/api/v1/auth/logout': envelope(null),
    })
    window.history.pushState({}, '', '/widgets/7?view=full')
    render(<App catalog={[widget]} />)
    expect(await screen.findByRole('heading', { name: 'Widget' })).toBeInTheDocument()

    recordVital({ name: 'INP', value: 40 })
    flushVitals()
    expect(await pageOfBeacon(beacon, 0)).toBe('/widgets/:widgetId')

    await userEvent.click(screen.getByRole('button', { name: /Alice Doe/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
    await continueToSignIn()
    recordVital({ name: 'LCP', value: 900 })
    flushVitals()
    expect(await pageOfBeacon(beacon, 1)).toBe('/login')
  })
})
