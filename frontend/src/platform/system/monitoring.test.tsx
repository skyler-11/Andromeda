import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { components } from '@/platform/api/schema.gen'
import { envelope, errorResponse, stubApi } from '@/test/api'
import { queriesFor, renderPage } from '@/test/render'

import { SystemHealthPage } from './SystemHealth.view'
import { METRICS_POLL_MS } from './system.hook'
import { alertPage, metrics, opsAlert, signals } from './system.test-data'

// jsdom has no canvas; the stand-ins show what each chart was given.
vi.mock('chart.js', () => import('@/test/chartjs.mock'))
vi.mock('react-chartjs-2', () => import('@/test/chartjs.mock'))

type SystemStatus = components['schemas']['SystemStatus']

const METRICS = '/api/v1/admin/metrics'
const ALERTS = '/api/v1/admin/alerts'

const status: SystemStatus = {
  app: { name: 'Test App', version: '1.4.0', platformVersion: '0.3.0', environment: 'production', pythonVersion: '3.13.1', startedAt: new Date().toISOString(), uptimeSeconds: 60 },
  database: { dialect: 'sqlite', up: true, latencyMs: 2 },
  modules: [],
  maintenance: { enabled: false, message: null, since: null, changedBy: null },
  jobs: [],
  routes: [{ method: 'GET', route: '/api/v1/meta', count: 340, serverErrors: 0, p50Ms: 2, p95Ms: 5, p99Ms: 9, maxMs: 40 }],
  recentErrors: [],
  backupsAvailable: false,
  latestBackup: null,
}

function renderSystem(routes: Parameters<typeof stubApi>[0] = {}, { at = '/', modules = [] as string[] } = {}) {
  const fetchMock = stubApi({ '/api/v1/admin/system': envelope(status), [METRICS]: envelope(metrics()), ...routes })
  renderPage(<SystemHealthPage modules={modules} />, { role: 'SUPER_ADMIN' }, { at })
  return fetchMock
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') })
  document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
}

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(document, 'visibilityState')
})

describe('System health → Overview signals', () => {
  it('shows the last 5 minutes with the hour beneath, and an Apdex rating', async () => {
    renderSystem({
      [METRICS]: envelope(metrics({ recent: signals({ requestsPerMinute: 12.34, errors: 2, errorRate: 0.031, p95Ms: 1250, apdex: 0.78 }) })),
    })
    const section = await screen.findByRole('region', { name: 'Last 5 minutes' })
    const card = (label: string) => within(section).getByText(label).closest('section') as HTMLElement
    expect(card('Requests per minute')).toHaveTextContent('12.3')
    expect(card('Requests per minute')).toHaveTextContent('Last hour: 20')
    expect(card('Error rate')).toHaveTextContent('3.1%')
    expect(card('Error rate')).toHaveTextContent('2 server errors')
    expect(card('Error rate')).toHaveTextContent('Last hour: 0.25% · 3 server errors')
    expect(card('Response time (p95)')).toHaveTextContent('1.25 s')
    expect(card('Response time (p95)')).toHaveTextContent('Slow')
    expect(card('Apdex')).toHaveTextContent('0.78')
    expect(card('Apdex')).toHaveTextContent('Fair')
    expect(card('Apdex')).toHaveTextContent('Last hour: 0.95')
    expect(within(section).getByText('2 in progress now')).toBeInTheDocument()
  })

  it('says when there was no traffic instead of showing a rating', async () => {
    renderSystem({ [METRICS]: envelope(metrics({ recent: signals({ requests: 0, requestsPerMinute: 0, p95Ms: null, apdex: null }) })) })
    const section = await screen.findByRole('region', { name: 'Last 5 minutes' })
    expect(within(section).getByText('No requests')).toBeInTheDocument()
    expect(within(section).getAllByText('–').length).toBeGreaterThanOrEqual(2)
  })

  it('links open alerts to the Alerts tab', async () => {
    renderSystem({ [METRICS]: envelope(metrics({ openAlerts: 2 })), [ALERTS]: envelope(alertPage([opsAlert()])) })
    expect(await screen.findByText('2 open alerts')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Review alerts' }))
    expect(await screen.findByRole('tab', { name: 'Alerts' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByRole('row', { name: /Dependency down: Mail server/ })).toBeInTheDocument()
  })

  it('shows no alert banner when nothing is open', async () => {
    renderSystem()
    await screen.findByRole('region', { name: 'Last 5 minutes' })
    expect(screen.queryByRole('link', { name: 'Review alerts' })).not.toBeInTheDocument()
  })

  it('lists dependencies and checks them again on request', async () => {
    let checks = 0
    renderSystem({
      '/api/v1/admin/metrics/health-checks': () => {
        checks += 1
        return envelope([{ name: 'Database', critical: true, up: true, latencyMs: 3, checkedAt: new Date().toISOString(), error: null }])
      },
    })
    const list = await screen.findByRole('list', { name: 'Dependency checks' })
    const items = within(list).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent(/Up\s*Database\s*Critical/)
    expect(items[0]).toHaveTextContent('2 ms')
    expect(items[1]).toHaveTextContent(/Down\s*Mail server\s*Optional/)
    expect(items[1]).toHaveTextContent('Timeout')

    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(await screen.findByText('Dependencies checked.')).toBeInTheDocument()
    expect(checks).toBe(1)
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
  })

  it('shows why a health check was refused', async () => {
    renderSystem({ '/api/v1/admin/metrics/health-checks': { ...errorResponse(429, 'RATE_LIMITED', 'Too many requests'), headers: { 'Retry-After': '30' } } })
    await userEvent.click(await screen.findByRole('button', { name: 'Check now' }))
    expect(await screen.findByText('Too many requests. Try again in 30 seconds.')).toBeInTheDocument()
  })

  it('keeps the status cards when metrics fail, with a retry', async () => {
    let attempts = 0
    renderSystem({ [METRICS]: () => (++attempts === 1 ? errorResponse(500, 'INTERNAL_ERROR', 'Server error') : envelope(metrics())) })
    expect(await screen.findByRole('alert')).toHaveTextContent('Server error')
    expect(screen.getByText('1.4.0')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'Last 5 minutes' })).toBeInTheDocument()
  })

  it('re-reads metrics every 15 s while the page is visible, and not while it is hidden', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const fetchMock = renderSystem()
    await screen.findByRole('region', { name: 'Last 5 minutes' })
    expect(queriesFor(fetchMock, METRICS)).toHaveLength(1)

    await act(async () => vi.advanceTimersByTime(METRICS_POLL_MS))
    await waitFor(() => expect(queriesFor(fetchMock, METRICS)).toHaveLength(2))

    act(() => setHidden(true))
    await act(async () => vi.advanceTimersByTime(METRICS_POLL_MS * 3))
    expect(queriesFor(fetchMock, METRICS)).toHaveLength(2)

    // Back in view: read at once rather than waiting for the next tick.
    act(() => setHidden(false))
    await waitFor(() => expect(queriesFor(fetchMock, METRICS)).toHaveLength(3))
  })
})

describe('System health → Performance', () => {
  it('draws traffic and runtime charts with text alternatives, runtime facts and Web Vitals', async () => {
    renderSystem({}, { at: '/?tab=performance' })
    expect(await screen.findByRole('img', { name: 'Requests per minute' })).toBeInTheDocument()
    expect(screen.getByText(/1,270 requests and 3 server errors in the last 60 minutes; the busiest minute was .+ with 90\./)).toBeInTheDocument()
    expect(screen.getByText(/The slowest minute's p95 was 1\.8 s/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Memory' })).toBeInTheDocument()
    expect(screen.getByText('Memory now 182 MB; highest in the last hour 182 MB.')).toBeInTheDocument()
    expect(screen.getByText(/At most 2 database connections in use and 3 requests in progress/)).toBeInTheDocument()

    expect(screen.getByText('1 of 15 in use')).toBeInTheDocument()
    expect(screen.getByText('1 of 40 busy')).toBeInTheDocument()
    expect(screen.getByText('120 / 10 / 1')).toBeInTheDocument()

    expect(screen.getByRole('table', { name: 'API timings per route' })).toBeInTheDocument()
    const vitals = screen.getByRole('table', { name: 'Web Vitals per page' })
    const home = within(vitals).getByRole('row', { name: /^\/ / })
    expect(home).toHaveTextContent('1.84 s')
    expect(home).toHaveTextContent('Good')
    expect(home).toHaveTextContent('0.123')
    expect(home).toHaveTextContent('Needs work')
    expect(home).toHaveTextContent('12 samples')
    expect(within(vitals).getByRole('row', { name: /requests\/:id/ })).toHaveTextContent(/620 ms\s*Poor/)
  })

  it('says when no Web Vitals or runtime samples have arrived yet', async () => {
    renderSystem({ [METRICS]: envelope(metrics({ vitals: [], runtimeHistory: [] })) }, { at: '/?tab=performance' })
    expect(await screen.findByText('No measurements yet')).toBeInTheDocument()
    expect(screen.getByText(/Not enough samples yet/)).toBeInTheDocument()
  })
})

describe('System health → Alerts', () => {
  it('opens from the alert email link and lists open alerts first', async () => {
    const fetchMock = renderSystem(
      { [ALERTS]: envelope(alertPage([opsAlert(), opsAlert({ id: 8, rule: 'memory', subject: 'memory', severity: 'critical', message: 'Memory is high.', value: '1650 MB' })])) },
      { at: '/?tab=alerts' },
    )
    const table = await screen.findByRole('table', { name: 'Alerts' })
    expect(screen.getByRole('tab', { name: 'Alerts' })).toHaveAttribute('aria-selected', 'true')
    expect(Object.fromEntries(queriesFor(fetchMock, ALERTS)[0] ?? [])).toEqual({ status: 'open', page: '1', pageSize: '20' })
    const memory = within(table).getByRole('row', { name: /Memory/ })
    expect(memory).toHaveTextContent('Critical')
    expect(memory).toHaveTextContent('Memory is high.')
    expect(memory).toHaveTextContent('1650 MB')
  })

  it('acknowledges an open alert and shows who did', async () => {
    let acknowledged = false
    const posts: string[] = []
    renderSystem(
      {
        [ALERTS]: () =>
          envelope(alertPage([acknowledged ? opsAlert({ acknowledgedAt: new Date().toISOString(), acknowledgedBy: 'alice' }) : opsAlert()])),
        '/api/v1/admin/alerts/7/acknowledge': (request) => {
          posts.push(request.method)
          acknowledged = true
          return envelope(opsAlert({ acknowledgedAt: new Date().toISOString(), acknowledgedBy: 'alice' }), 'Alert acknowledged')
        },
      },
      { at: '/?tab=alerts' },
    )
    const button = await screen.findByRole('button', { name: 'Acknowledge Dependency down: Mail server' })
    await userEvent.click(button)
    expect(await screen.findByText('Alert acknowledged')).toBeInTheDocument()
    expect(posts).toEqual(['POST'])
    const row = await screen.findByRole('row', { name: /alice/ })
    expect(within(row).queryByRole('button', { name: /Acknowledge/ })).not.toBeInTheDocument()
  })

  it('shows why acknowledging failed', async () => {
    renderSystem(
      {
        [ALERTS]: envelope(alertPage([opsAlert()])),
        '/api/v1/admin/alerts/7/acknowledge': errorResponse(404, 'ALERT_NOT_FOUND', 'The alert was not found.'),
      },
      { at: '/?tab=alerts' },
    )
    const button = await screen.findByRole('button', { name: /^Acknowledge / })
    await userEvent.click(button)
    expect(await screen.findByText('The alert was not found.')).toBeInTheDocument()
    expect(button).toBeEnabled()
  })

  it('switches to all alerts from page 1, with resolved ones and no Acknowledge for them', async () => {
    const fetchMock = renderSystem(
      {
        [ALERTS]: (request) =>
          new URL(request.url).searchParams.get('status') === 'all'
            ? envelope(alertPage([opsAlert({ status: 'resolved', resolvedAt: new Date().toISOString() })]))
            : envelope(alertPage([])),
      },
      { at: '/?tab=alerts' },
    )
    expect(await screen.findByText('No open alerts')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'All, including resolved' }))
    const row = await screen.findByRole('row', { name: /Mail server/ })
    expect(row).toHaveTextContent('Resolved')
    expect(row).toHaveTextContent('Not yet')
    expect(within(row).queryByRole('button')).not.toBeInTheDocument()
    expect(queriesFor(fetchMock, ALERTS).at(-1)?.get('status')).toBe('all')
  })

  it.each([
    [['ops@example.test'], ['email'], /Sent to ops@example\.test/],
    [['ops@example.test'], [], /the email module is off/],
    [[], ['email'], /No one is emailed about alerts/],
  ])('explains who is emailed (%#)', async (notify, modules, text) => {
    renderSystem({ [ALERTS]: envelope(alertPage([], notify)) }, { at: '/?tab=alerts', modules })
    expect(await screen.findByText(text)).toBeInTheDocument()
  })
})
