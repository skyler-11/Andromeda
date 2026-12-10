import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { components } from '@/platform/api/schema.gen'
import { envelope, stubApi } from '@/test/api'
import { queriesFor, renderPage } from '@/test/render'

import { SystemHealthPage } from './SystemHealth.view'
import { LOGS_AUTO_REFRESH_MS } from './system.hook'
import { metrics } from './system.test-data'

type SystemStatus = components['schemas']['SystemStatus']
type LogEntry = components['schemas']['LogEntry']

const LOGS = '/api/v1/admin/logs'
const TRACEBACK = 'Traceback (most recent call last):\n  File "app/x.py", line 3, in f\nKeyError: 42'

const status: SystemStatus = {
  app: { name: 'Test App', version: '1.4.0', platformVersion: '0.3.0', environment: 'production', pythonVersion: '3.13.1', startedAt: new Date().toISOString(), uptimeSeconds: 60 },
  database: { dialect: 'sqlite', up: true, latencyMs: 2 },
  modules: [],
  maintenance: { enabled: false, message: null, since: null, changedBy: null },
  jobs: [],
  routes: [],
  recentErrors: [{ at: new Date().toISOString(), requestId: 'req-42', method: 'POST', route: '/api/v1/admin/users', error: 'KeyError' }],
  backupsAvailable: false,
  latestBackup: null,
}

const ENTRIES: LogEntry[] = [
  {
    timestamp: '2026-12-09T08:00:02Z',
    level: 'info',
    event: 'http_request',
    logger: 'app.access',
    requestId: 'abc123',
    fields: { method: 'POST', route: '/api/v1/admin/users', status: '201', duration_ms: '12.5', user_id: '1' },
  },
  {
    timestamp: '2026-12-09T08:00:01Z',
    level: 'error',
    event: 'unhandled_error',
    logger: 'app',
    requestId: 'req-42',
    fields: { error: 'KeyError', exception: TRACEBACK },
  },
]

const tail = (entries: LogEntry[] = ENTRIES, available = true) =>
  envelope({ available, file: available ? 'andromeda.log' : null, entries: available ? entries : [] })

function renderSystem(logs: Parameters<typeof stubApi>[0][string] = tail(), at = '/') {
  const fetchMock = stubApi({ '/api/v1/admin/system': envelope(status), '/api/v1/admin/metrics': envelope(metrics()), [LOGS]: logs })
  renderPage(<SystemHealthPage />, { role: 'SUPER_ADMIN' }, { at })
  return fetchMock
}

const openLogs = () => userEvent.click(screen.getByRole('tab', { name: 'Logs' }))
const lastQuery = (fetchMock: ReturnType<typeof stubApi>) => queriesFor(fetchMock, LOGS).at(-1)

afterEach(() => {
  vi.useRealTimers()
})

describe('System health → Logs', () => {
  it('reads the log only when the tab is opened, with the default filters', async () => {
    const fetchMock = renderSystem()
    expect(await screen.findByText('1.4.0')).toBeInTheDocument()
    expect(queriesFor(fetchMock, LOGS)).toHaveLength(0)

    await openLogs()
    const table = await screen.findByRole('table', { name: 'Server log lines, newest first' })
    expect(queriesFor(fetchMock, LOGS)).toHaveLength(1)
    expect(Object.fromEntries(lastQuery(fetchMock) ?? [])).toEqual({ level: 'info', limit: '200' })

    const request = within(table).getByRole('row', { name: /http_request/ })
    expect(request).toHaveTextContent('info')
    expect(request).toHaveTextContent('POST /api/v1/admin/users 201 · 12.5 ms')
    expect(screen.getByText('Reading the end of andromeda.log.')).toBeInTheDocument()
  })

  it('filters by level, debounced text, request ID and number of lines', async () => {
    const fetchMock = renderSystem()
    await screen.findByText('1.4.0')
    await openLogs()
    await screen.findByRole('table', { name: 'Server log lines, newest first' })

    await userEvent.selectOptions(screen.getByLabelText('Level'), 'warning')
    await waitFor(() => expect(lastQuery(fetchMock)?.get('level')).toBe('warning'))

    const calls = queriesFor(fetchMock, LOGS).length
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'KeyErr')
    // One request after typing pauses, not one per keystroke.
    await waitFor(() => expect(lastQuery(fetchMock)?.get('search')).toBe('KeyErr'))
    expect(queriesFor(fetchMock, LOGS).length).toBe(calls + 1)

    await userEvent.type(screen.getByRole('searchbox', { name: 'Request ID' }), 'req-42')
    await waitFor(() => expect(lastQuery(fetchMock)?.get('requestId')).toBe('req-42'))

    await userEvent.selectOptions(screen.getByLabelText('Lines'), '50')
    await waitFor(() => expect(lastQuery(fetchMock)?.get('limit')).toBe('50'))
    expect(lastQuery(fetchMock)?.get('search')).toBe('KeyErr')
  })

  it('filters to a request when its ID is clicked', async () => {
    const fetchMock = renderSystem()
    await screen.findByText('1.4.0')
    await openLogs()
    const row = await screen.findByRole('row', { name: /http_request/ })

    await userEvent.click(within(row).getByRole('button', { name: 'Show only lines for request abc123' }))
    await waitFor(() => expect(lastQuery(fetchMock)?.get('requestId')).toBe('abc123'))
    expect(screen.getByRole('searchbox', { name: 'Request ID' })).toHaveValue('abc123')
  })

  it('names a shortened request ID as shown, with the full ID as its description', async () => {
    const id = '4f1a2b3c-9d0e-4c2b-8a7f-0123456789ab'
    const fetchMock = renderSystem(tail([{ ...ENTRIES[0]!, requestId: id }]))
    await screen.findByText('1.4.0')
    await openLogs()
    const row = await screen.findByRole('row', { name: /http_request/ })

    // Speech users say the visible text, so the name contains it (WCAG 2.5.3, label in name).
    const button = within(row).getByRole('button', { name: 'Show only lines for request 4f1a2b3c-9d0' })
    expect(button).toHaveTextContent('4f1a2b3c-9d0…')
    expect(button).toHaveAccessibleDescription(id)
    await userEvent.click(button)
    await waitFor(() => expect(lastQuery(fetchMock)?.get('requestId')).toBe(id))
  })

  it('expands a line to all its fields, with the traceback in a scrollable block', async () => {
    renderSystem()
    await screen.findByText('1.4.0')
    await openLogs()
    const row = await screen.findByRole('row', { name: /unhandled_error/ })
    const toggle = within(row).getByRole('button', { name: /Show all fields of unhandled_error/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const details = document.getElementById(toggle.getAttribute('aria-controls') ?? '') as HTMLElement
    expect(details).toBeVisible()
    expect(within(details).getByText('KeyError')).toBeInTheDocument()
    const traceback = within(details).getByText(/Traceback \(most recent call last\)/)
    expect(traceback.tagName).toBe('PRE')
    expect(traceback).toHaveTextContent('KeyError: 42')
  })

  it('explains that APP_LOG_DIR is needed when there is no log file', async () => {
    renderSystem(tail([], false))
    await screen.findByText('1.4.0')
    await openLogs()
    expect(await screen.findByText('Logs are not written to a file')).toBeInTheDocument()
    expect(screen.getByText(/Set APP_LOG_DIR/)).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Server log lines, newest first' })).not.toBeInTheDocument()
  })

  it('says when no lines match', async () => {
    renderSystem(tail([]))
    await screen.findByText('1.4.0')
    await openLogs()
    expect(await screen.findByText('No log lines match')).toBeInTheDocument()
  })

  it('opens filtered to a request from the Errors tab', async () => {
    const fetchMock = renderSystem()
    await screen.findByText('1.4.0')
    await userEvent.click(screen.getByRole('tab', { name: 'Errors' }))
    await userEvent.click(await screen.findByRole('link', { name: 'Show log lines for request req-42' }))

    expect(await screen.findByRole('tab', { name: 'Logs' })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(lastQuery(fetchMock)?.get('requestId')).toBe('req-42'))
    expect(screen.getByRole('searchbox', { name: 'Request ID' })).toHaveValue('req-42')
  })

  it('refreshes on request and every 10 s while auto-refresh is on', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = renderSystem()
    await screen.findByText('1.4.0')
    await user.click(screen.getByRole('tab', { name: 'Logs' }))
    await screen.findByRole('table', { name: 'Server log lines, newest first' })
    expect(queriesFor(fetchMock, LOGS)).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => expect(queriesFor(fetchMock, LOGS)).toHaveLength(2))

    await act(async () => vi.advanceTimersByTime(LOGS_AUTO_REFRESH_MS * 2))
    expect(queriesFor(fetchMock, LOGS)).toHaveLength(2)

    await user.click(screen.getByRole('switch', { name: 'Auto-refresh every 10 s' }))
    await act(async () => vi.advanceTimersByTime(LOGS_AUTO_REFRESH_MS))
    await waitFor(() => expect(queriesFor(fetchMock, LOGS)).toHaveLength(3))

    // Leaving the tab stops it.
    await user.click(screen.getByRole('tab', { name: 'Overview' }))
    await act(async () => vi.advanceTimersByTime(LOGS_AUTO_REFRESH_MS * 2))
    expect(queriesFor(fetchMock, LOGS)).toHaveLength(3)
  })
})
