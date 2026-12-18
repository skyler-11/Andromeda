import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { components } from '@/platform/api/schema.gen'
import { envelope, stubApi, testUser } from '@/test/api'
import { queriesFor, renderPage } from '@/test/render'

import { LIVE_MAX_FAILURES, LIVE_READY_TIMEOUT_MS, LIVE_RETRY_MS } from './liveLogs.hook'
import { SystemTestPage } from './system.test-page'
import { LOGS_FALLBACK_POLL_MS } from './system.hook'
import { metrics } from './system.test-data'

type LogEntry = components['schemas']['LogEntry']

const LOGS = '/api/v1/admin/logs'

/** Records every stream the page opens; tests play the server's frames into it. */
class FakeEventSource {
  static instances: FakeEventSource[] = []
  readonly url: string
  closed = false
  private listeners = new Map<string, ((event: Event) => void)[]>()

  constructor(url: string | URL) {
    this.url = String(url)
    FakeEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: (event: Event) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  close() {
    this.closed = true
  }

  emit(type: string, data?: unknown) {
    const event = type === 'error' ? new Event('error') : new MessageEvent(type, { data: data === undefined ? '{}' : JSON.stringify(data) })
    act(() => this.listeners.get(type)?.forEach((listener) => listener(event)))
  }

  /** A frame whose data is not JSON. */
  emitRaw(type: string, data: string) {
    act(() => this.listeners.get(type)?.forEach((listener) => listener(new MessageEvent(type, { data }))))
  }

  static last(): FakeEventSource {
    const source = FakeEventSource.instances.at(-1)
    if (!source) throw new Error('No EventSource was opened')
    return source
  }
}

const line = (event: string, overrides: Partial<LogEntry> = {}): LogEntry => ({
  timestamp: new Date().toISOString(),
  level: 'info',
  event,
  logger: 'app',
  requestId: null,
  fields: {},
  ...overrides,
})

const TAIL = [line('tail_line', { fields: { message: 'original line' } })]

function renderLogs(entries: LogEntry[] = TAIL) {
  const fetchMock = stubApi({
    '/api/v1/admin/system': envelope({}),
    '/api/v1/admin/metrics': envelope(metrics()),
    '/api/v1/auth/me': envelope(testUser({ role: 'SUPER_ADMIN' })),
    [LOGS]: envelope({ available: true, file: 'andromeda.log', entries }),
  })
  renderPage(<SystemTestPage />, { role: 'SUPER_ADMIN' }, { at: '/?tab=logs' })
  return fetchMock
}

async function goLive(user = userEvent.setup()) {
  await screen.findByRole('row', { name: /tail_line/ })
  await user.click(screen.getByRole('switch', { name: 'Live' }))
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  return FakeEventSource.last()
}

const liveStatus = () => screen.getByText(/^Live view status:/).parentElement as HTMLElement

beforeEach(() => {
  FakeEventSource.instances = []
  vi.stubGlobal('EventSource', FakeEventSource)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('System health → Logs, live view', () => {
  it('streams new lines to the top once the server says ready, after refreshing the session', async () => {
    const fetchMock = renderLogs()
    const source = await goLive()
    expect(source.url).toBe('/api/v1/admin/logs/stream?level=info')
    // The session is refreshed through the API client first: EventSource cannot do it.
    expect(queriesFor(fetchMock, '/api/v1/auth/me')).toHaveLength(1)
    expect(liveStatus()).toHaveTextContent('Connecting…')

    source.emit('ready')
    expect(liveStatus()).toHaveTextContent('Live')
    source.emit('log', line('first_live', { requestId: 'r-1' }))
    source.emit('log', line('second_live'))
    // Malformed frames are ignored rather than breaking the table.
    source.emitRaw('log', 'not json')

    const rows = within(screen.getByRole('table', { name: 'Server log lines, newest first' })).getAllByRole('rowheader')
    expect(rows.map((row) => row.textContent)).toEqual(['second_live', 'first_live', 'tail_line'])
  })

  it('applies the search and request filters to streamed lines', async () => {
    renderLogs()
    const user = userEvent.setup()
    const source = await goLive(user)
    source.emit('ready')
    await user.type(screen.getByRole('searchbox', { name: 'Request ID' }), 'r-2')
    await waitFor(() => expect(screen.getByText('No log lines match')).toBeInTheDocument())
    source.emit('log', line('other_request', { requestId: 'r-1' }))
    source.emit('log', line('wanted', { requestId: 'r-2' }))
    expect(within(screen.getByRole('table')).getAllByRole('rowheader').map((row) => row.textContent)).toEqual(['wanted'])
  })

  it('keeps the selected details when new live lines arrive', async () => {
    renderLogs()
    const user = userEvent.setup()
    const source = await goLive(user)
    source.emit('ready')
    await user.click(screen.getByRole('button', { name: /Show all fields of tail_line/ }))
    source.emit('log', { ...TAIL[0], fields: { message: 'new line' } })
    const panel = screen.getByRole('complementary', { name: 'Log details' })
    expect(panel).toHaveTextContent('tail_line')
    expect(JSON.parse(within(panel).getByLabelText('JSON').textContent ?? '')).toEqual(TAIL[0])
  })

  it('keeps older pages stable as live lines arrive, then shows latest on page one', async () => {
    const entries = Array.from({ length: 25 }, (_, index) => line(index === 0 ? 'tail_line' : `line-${index}`))
    renderLogs(entries)
    const user = userEvent.setup()
    const source = await goLive(user)
    source.emit('ready')
    const pager = screen.getByRole('navigation', { name: 'Pagination' })
    await user.click(within(pager).getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('rowheader', { name: 'line-20' })).toBeInTheDocument()
    source.emit('log', line('new_live'))
    expect(screen.getByRole('rowheader', { name: 'line-20' })).toBeInTheDocument()
    expect(pager).toHaveTextContent('25 loaded lines')
    await user.click(within(pager).getByRole('button', { name: 'Previous' }))
    expect(screen.getByRole('rowheader', { name: 'new_live' })).toBeInTheDocument()
    expect(pager).toHaveTextContent('26 loaded lines')
  })

  it('pauses the table while lines keep arriving, and catches up on resume', async () => {
    renderLogs()
    const user = userEvent.setup()
    const source = await goLive(user)
    source.emit('ready')
    await user.click(screen.getByRole('button', { name: 'Pause' }))
    source.emit('log', line('while_paused'))
    expect(liveStatus()).toHaveTextContent('Paused · 1 new')
    expect(screen.queryByRole('rowheader', { name: 'while_paused' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Resume' }))
    expect(screen.getByRole('rowheader', { name: 'while_paused' })).toBeInTheDocument()
    expect(liveStatus()).toHaveTextContent('Live')
  })

  it('reconnects when the server ends the stream', async () => {
    renderLogs()
    const source = await goLive()
    source.emit('ready')
    source.emit('end', { reason: 'lifetime' })
    expect(source.closed).toBe(true)
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(2))
    FakeEventSource.last().emit('ready')
    expect(liveStatus()).toHaveTextContent('Live')
  })

  it('falls back to polling every 5 s when no ready frame arrives (a buffering proxy)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = renderLogs()
    const source = await goLive(user)
    const before = queriesFor(fetchMock, LOGS).length

    await act(async () => vi.advanceTimersByTime(LIVE_READY_TIMEOUT_MS))
    expect(source.closed).toBe(true)
    expect(await screen.findByText('Live view unavailable, refreshing every few seconds')).toBeInTheDocument()
    expect(screen.getByText(/deploy\/server\/README\.txt/)).toBeInTheDocument()
    expect(liveStatus()).toHaveTextContent('Refreshing every 5 s')
    // The note is calm information, not an error.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await act(async () => vi.advanceTimersByTime(LOGS_FALLBACK_POLL_MS))
    await waitFor(() => expect(queriesFor(fetchMock, LOGS).length).toBe(before + 1))
    await act(async () => vi.advanceTimersByTime(LOGS_FALLBACK_POLL_MS))
    await waitFor(() => expect(queriesFor(fetchMock, LOGS).length).toBe(before + 2))
    expect(FakeEventSource.instances).toHaveLength(1)

    // Turning Live off stops the polling.
    await user.click(screen.getByRole('switch', { name: 'Live' }))
    await act(async () => vi.advanceTimersByTime(LOGS_FALLBACK_POLL_MS * 3))
    expect(queriesFor(fetchMock, LOGS).length).toBe(before + 2)
    expect(screen.queryByText('Live view unavailable, refreshing every few seconds')).not.toBeInTheDocument()
  })

  it('retries after errors, then falls back to polling', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderLogs()
    await goLive(user)
    for (let attempt = 1; attempt < LIVE_MAX_FAILURES; attempt += 1) {
      FakeEventSource.last().emit('error')
      expect(liveStatus()).toHaveTextContent('Connecting…')
      await act(async () => vi.advanceTimersByTime(LIVE_RETRY_MS))
      await waitFor(() => expect(FakeEventSource.instances).toHaveLength(attempt + 1))
    }
    FakeEventSource.last().emit('error')
    expect(await screen.findByText('Live view unavailable, refreshing every few seconds')).toBeInTheDocument()
    expect(FakeEventSource.instances.every((source) => source.closed)).toBe(true)
  })

  it('closes the stream when the tab is left', async () => {
    renderLogs()
    const source = await goLive()
    source.emit('ready')
    await userEvent.click(within(screen.getByRole('navigation', { name: 'System navigation' })).getByRole('link', { name: 'Overview' }))
    expect(source.closed).toBe(true)
  })
})
