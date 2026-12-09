import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  flushVitals,
  installWebVitals,
  MAX_BATCH,
  recordVital,
  resetWebVitals,
  routePatternOf,
  setVitalsRoute,
  webVitalsInstalled,
} from './vitals'

function hide() {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
  document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
}

async function beaconBody(beacon: ReturnType<typeof vi.fn>, call = 0) {
  const [url, blob] = beacon.mock.calls[call] as [string, Blob]
  return { url, type: blob.type, body: JSON.parse(await blob.text()) as { items: { name: string; value: number; page: string }[] } }
}

afterEach(() => {
  resetWebVitals()
  Reflect.deleteProperty(document, 'visibilityState')
})

describe('route patterns', () => {
  it.each([
    [['/'], '/'],
    [['/', undefined], '/'],
    [['/', 'admin/system'], '/admin/system'],
    [['/', 'requests/:id'], '/requests/:id'],
    [['/login'], '/login'],
    [['/', '*'], '/*'],
  ])('joins %j to %s', (paths, pattern) => {
    expect(routePatternOf(paths)).toBe(pattern)
  })
})

describe('Web Vitals reporting', () => {
  it('is off in tests unless forced', () => {
    installWebVitals()
    expect(webVitalsInstalled()).toBe(false)
    installWebVitals({ force: true })
    expect(webVitalsInstalled()).toBe(true)
  })

  it('sends the latest value of each metric with its route pattern, in one beacon when the page is hidden', async () => {
    const beacon = vi.fn(() => true)
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon })
    installWebVitals({ force: true })
    window.history.pushState({}, '', '/requests/42?tab=history#notes')
    recordVital({ name: 'TTFB', value: 80 })
    setVitalsRoute('/requests/:id')
    recordVital({ name: 'INP', value: 120 })
    recordVital({ name: 'INP', value: 360 })
    recordVital({ name: 'CLS', value: 0.04 })
    expect(beacon).not.toHaveBeenCalled()

    hide()
    expect(beacon).toHaveBeenCalledTimes(1)
    const { url, type, body } = await beaconBody(beacon)
    expect(url).toBe(`${window.location.origin}/api/v1/client-metrics`)
    expect(type).toBe('application/json')
    // Before the router reported, the bare path: never the query or the fragment.
    expect(body.items).toEqual([
      { name: 'TTFB', value: 80, page: '/requests/42' },
      { name: 'INP', value: 360, page: '/requests/:id' },
      { name: 'CLS', value: 0.04, page: '/requests/:id' },
    ])
    expect(body.items.length).toBeLessThanOrEqual(MAX_BATCH)

    // Sent values are not sent again.
    hide()
    expect(beacon).toHaveBeenCalledTimes(1)
  })

  it('clamps values to what the server accepts and skips non-numbers', async () => {
    const beacon = vi.fn(() => true)
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon })
    setVitalsRoute('/')
    recordVital({ name: 'LCP', value: 9_999_999 })
    recordVital({ name: 'FCP', value: -3 })
    recordVital({ name: 'TTFB', value: Number.NaN })
    flushVitals()
    expect((await beaconBody(beacon)).body.items).toEqual([
      { name: 'LCP', value: 600_000, page: '/' },
      { name: 'FCP', value: 0, page: '/' },
    ])
  })

  it('falls back to a keepalive fetch when the beacon is refused, and never throws', async () => {
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: vi.fn(() => false) })
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)
    setVitalsRoute('/login')
    recordVital({ name: 'LCP', value: 1200 })
    flushVitals()
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${window.location.origin}/api/v1/client-metrics`)
    expect(init).toMatchObject({ method: 'POST', keepalive: true })
    expect(JSON.parse(String(init.body))).toEqual({ items: [{ name: 'LCP', value: 1200, page: '/login' }] })

    vi.stubGlobal('navigator', {
      ...navigator,
      sendBeacon: () => {
        throw new Error('blocked')
      },
    })
    vi.stubGlobal('fetch', () => {
      throw new Error('offline')
    })
    recordVital({ name: 'LCP', value: 1300 })
    expect(() => flushVitals()).not.toThrow()
  })
})
