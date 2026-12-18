import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { components } from '@/platform/api/schema.gen'
import { envelope, stubApi } from '@/test/api'
import { queriesFor, renderPage } from '@/test/render'

import { SystemTestPage } from './system.test-page'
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
    fields: { method: 'POST', route: '/api/v1/admin/users', status: '201', duration_ms: '12.5', user_id: '1', user: 'alice', client_ip: '192.0.2.10' },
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
  renderPage(<SystemTestPage />, { role: 'SUPER_ADMIN' }, { at })
  return fetchMock
}

const navigationLink = (name: string) => within(screen.getByRole('navigation', { name: 'System navigation' })).getByRole('link', { name })
const openLogs = () => userEvent.click(navigationLink('Logs'))
const lastQuery = (fetchMock: ReturnType<typeof stubApi>) => queriesFor(fetchMock, LOGS).at(-1)

afterEach(() => {
  vi.useRealTimers()
})

describe('System health → Logs', () => {
  it('lets log rows and details grow with the page while keeping horizontal table scrolling', async () => {
    renderSystem(tail(), '/?tab=logs')
    const region = await screen.findByRole('region', { name: 'Log lines' })
    expect(region).toHaveClass('overflow-x-auto')
    expect(region).not.toHaveClass('overflow-auto')
    await userEvent.click(screen.getByRole('button', { name: /Show all fields of unhandled_error/ }))
    const details = screen.getByRole('complementary', { name: 'Log details' })
    expect(details).not.toHaveClass('overflow-auto')
    expect(within(details).getByLabelText('JSON')).not.toHaveClass('max-h-96')
    const traceback = within(details).getByText((_, element) => element?.tagName === 'PRE' && element.textContent === TRACEBACK)
    expect(traceback).not.toHaveClass('max-h-72')
  })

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
    expect(request).toHaveTextContent('alice')
    expect(request).toHaveTextContent('192.0.2.10')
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

  it('toggles the narrow-screen filters without changing their values', async () => {
    const user = userEvent.setup()
    renderSystem()
    await screen.findByText('1.4.0')
    await openLogs()
    const toggle = screen.getByRole('button', { name: 'Filters' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.selectOptions(screen.getByLabelText('Level'), 'warning')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByLabelText('Level')).toHaveValue('warning')
  })

  it('filters to a request when its ID is clicked', async () => {
    const fetchMock = renderSystem()
    await screen.findByText('1.4.0')
    await openLogs()
    const row = await screen.findByRole('row', { name: /http_request/ })

    await userEvent.click(within(row).getByRole('button', { name: 'Show only lines for request abc123' }))
    await waitFor(() => expect(lastQuery(fetchMock)?.get('requestId')).toBe('abc123'))
    expect(screen.getByRole('searchbox', { name: 'Request ID' })).toHaveValue('abc123')
    expect(screen.queryByRole('complementary', { name: 'Log details' })).not.toBeInTheDocument()
  })

  it('opens and closes details by clicking the row while keeping keyboard access', async () => {
    const user = userEvent.setup()
    renderSystem()
    await screen.findByText('1.4.0')
    await openLogs()
    const row = await screen.findByRole('row', { name: /unhandled_error/ })
    const toggle = within(row).getByRole('button', { name: /Show all fields of unhandled_error/ })
    await user.click(within(row).getByRole('rowheader'))
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.click(within(row).getByRole('rowheader'))
    expect(screen.queryByRole('complementary', { name: 'Log details' })).not.toBeInTheDocument()
    toggle.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('complementary', { name: 'Log details' })).toBeVisible()
  })

  it('paginates loaded lines and resets to page one when the filters change', async () => {
    const user = userEvent.setup()
    const entries = Array.from({ length: 45 }, (_, index) => ({ ...ENTRIES[0]!, event: `line-${index + 1}` }))
    renderSystem(tail(entries))
    await screen.findByText('1.4.0')
    await openLogs()
    const pager = await screen.findByRole('navigation', { name: 'Pagination' })
    expect(pager).toHaveTextContent('Page 1 of 3 - 45 loaded lines')
    expect(screen.getByRole('rowheader', { name: 'line-20' })).toBeInTheDocument()
    expect(screen.queryByRole('rowheader', { name: 'line-21' })).not.toBeInTheDocument()
    await user.click(within(pager).getByRole('button', { name: 'Next' }))
    expect(pager).toHaveTextContent('Page 2 of 3')
    expect(screen.getByRole('rowheader', { name: 'line-21' })).toBeInTheDocument()
    expect(screen.getByText(/Older pages are a snapshot/)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Level'), 'warning')
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Pagination' })).toHaveTextContent('Page 1 of 3'))
  })

  it('keeps the selected details outside the table when navigating pages', async () => {
    const user = userEvent.setup()
    const entries = Array.from({ length: 25 }, (_, index) => ({ ...ENTRIES[0]!, event: `line-${index + 1}` }))
    renderSystem(tail(entries))
    await screen.findByText('1.4.0')
    await openLogs()
    await user.click(await screen.findByRole('rowheader', { name: 'line-1' }))
    const panel = screen.getByRole('complementary', { name: 'Log details' })
    const table = screen.getByRole('table', { name: 'Server log lines, newest first' })
    expect(table).toBeVisible()
    expect(table.contains(panel)).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('rowheader', { name: 'line-21' })).toBeVisible()
    expect(panel).toBeVisible()
    expect(panel).toHaveTextContent('line-1')
    await user.click(within(panel).getByRole('button', { name: 'Close log details' }))
    expect(screen.getByRole('region', { name: 'Log lines' })).toHaveFocus()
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
    const traceback = within(details).getByText((_, element) => element?.tagName === 'PRE' && element.textContent === TRACEBACK)
    expect(traceback.tagName).toBe('PRE')
    expect(traceback).toHaveTextContent('KeyError: 42')
  })

  it('shows and copies the selected viewer JSON, and closes or switches details', async () => {
    const user = userEvent.setup()
    renderSystem()
    await screen.findByText('1.4.0')
    await openLogs()
    const first = await screen.findByRole('row', { name: /http_request/ })
    const second = screen.getByRole('row', { name: /unhandled_error/ })
    await user.click(within(first).getByRole('button', { name: /Show all fields of http_request/ }))

    let panel = screen.getByRole('complementary', { name: 'Log details' })
    const jsonBlock = within(panel).getByLabelText('JSON')
    expect(JSON.parse(jsonBlock.textContent ?? '')).toEqual(ENTRIES[0])
    expect(within(panel).getByText(/fields are text and may be truncated/)).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Copy log JSON' }))
    expect(JSON.parse(await navigator.clipboard.readText())).toEqual(ENTRIES[0])

    const secondButton = within(second).getByRole('button', { name: /Show all fields of unhandled_error/ })
    await user.click(secondButton)
    panel = screen.getByRole('complementary', { name: 'Log details' })
    expect(JSON.parse(within(panel).getByLabelText('JSON').textContent ?? '')).toEqual(ENTRIES[1])
    await user.click(within(panel).getByRole('button', { name: 'Close log details' }))
    expect(screen.queryByRole('complementary', { name: 'Log details' })).not.toBeInTheDocument()
    expect(secondButton).toHaveFocus()
  })

  it('renders untrusted log values as text, preserving their JSON representation', async () => {
    const unsafe = '<img src=x onerror=alert(1)>'
    const entry = { ...ENTRIES[0]!, fields: { message: unsafe, nested: '{"number":5}' } }
    renderSystem(tail([entry]))
    await screen.findByText('1.4.0')
    await openLogs()
    await userEvent.click(await screen.findByRole('button', { name: /Show all fields of http_request/ }))
    const panel = screen.getByRole('complementary', { name: 'Log details' })
    expect(JSON.parse(within(panel).getByLabelText('JSON').textContent ?? '')).toEqual(entry)
    expect(panel.querySelector('img')).not.toBeInTheDocument()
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
    await userEvent.click(navigationLink('Errors'))
    await userEvent.click(await screen.findByRole('link', { name: 'Show log lines for request req-42' }))

    expect(await screen.findByRole('heading', { name: 'Logs' })).toBeInTheDocument()
    await waitFor(() => expect(lastQuery(fetchMock)?.get('requestId')).toBe('req-42'))
    expect(screen.getByRole('searchbox', { name: 'Request ID' })).toHaveValue('req-42')
  })

  it('opens a direct logs link with its request ID intact', async () => {
    const fetchMock = renderSystem(tail(), '/?tab=logs&requestId=req-42')
    await screen.findByRole('table', { name: 'Server log lines, newest first' })
    expect(screen.getByRole('searchbox', { name: 'Request ID' })).toHaveValue('req-42')
    expect(lastQuery(fetchMock)?.get('requestId')).toBe('req-42')
  })

  it('refreshes on request and every 10 s while auto-refresh is on', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = renderSystem()
    await screen.findByText('1.4.0')
    await user.click(navigationLink('Logs'))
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
    await user.click(navigationLink('Overview'))
    await act(async () => vi.advanceTimersByTime(LOGS_AUTO_REFRESH_MS * 2))
    expect(queriesFor(fetchMock, LOGS)).toHaveLength(3)
  })
})
