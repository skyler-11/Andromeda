import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { components } from '@/platform/api/schema.gen'
import { envelope, errorResponse, stubApi } from '@/test/api'
import { queriesFor, renderPage } from '@/test/render'

import { SystemTestPage } from './system.test-page'
import { metrics } from './system.test-data'

// jsdom has no canvas; the Performance tab's charts use the stand-ins.
vi.mock('chart.js', () => import('@/test/chartjs.mock'))
vi.mock('react-chartjs-2', () => import('@/test/chartjs.mock'))

type SystemStatus = components['schemas']['SystemStatus']

const HOUR = 3600 * 1000
const ago = (ms: number) => new Date(Date.now() - ms).toISOString()

function status(overrides: Partial<SystemStatus> = {}): SystemStatus {
  return {
    app: {
      name: 'Test App',
      version: '1.4.0',
      platformVersion: '0.3.0',
      environment: 'production',
      pythonVersion: '3.13.1',
      startedAt: ago(26 * HOUR),
      uptimeSeconds: 26 * 3600 + 120,
    },
    database: { dialect: 'sqlite', up: true, latencyMs: 2 },
    modules: ['audit'],
    maintenance: { enabled: false, message: null, since: null, changedBy: null },
    jobs: [
      { name: 'cleanup', intervalSeconds: 3600, running: false, runs: 3, failures: 0, lastStartedAt: ago(HOUR), lastSuccessAt: ago(HOUR), lastFailureAt: null, lastError: null },
      { name: 'email_delivery', intervalSeconds: 15, running: false, runs: 9, failures: 2, lastStartedAt: ago(1000), lastSuccessAt: ago(HOUR), lastFailureAt: ago(1000), lastError: 'SMTPConnectError' },
      { name: 'database_backup', intervalSeconds: 3600, running: true, runs: 1, failures: 0, lastStartedAt: ago(10), lastSuccessAt: null, lastFailureAt: null, lastError: null },
      { name: 'audit_retention', intervalSeconds: 86400, running: false, runs: 0, failures: 0, lastStartedAt: null, lastSuccessAt: null, lastFailureAt: null, lastError: null },
    ],
    routes: [
      { method: 'GET', route: '/api/v1/admin/users', count: 12, serverErrors: 0, p50Ms: 20, p95Ms: 1500, p99Ms: 1800, maxMs: 2100 },
      { method: 'GET', route: '/api/v1/meta', count: 340, serverErrors: 1, p50Ms: 2, p95Ms: 5, p99Ms: 9, maxMs: 40 },
    ],
    recentErrors: [],
    backupsAvailable: true,
    latestBackup: { name: 'app-20261208-0300-auto.db', kind: 'auto', createdAt: ago(HOUR), sizeBytes: 3 * 1024 * 1024 },
    ...overrides,
  }
}

const backups = (available = true) =>
  envelope({
    available,
    intervalHours: 24,
    keep: 14,
    items: available ? [{ name: 'app-20261208-0300-auto.db', kind: 'auto', createdAt: ago(HOUR), sizeBytes: 512 * 1024 }] : [],
  })

function renderSystem(routes: Parameters<typeof stubApi>[0] = {}, at = '/') {
  const fetchMock = stubApi({
    '/api/v1/admin/system': envelope(status()),
    '/api/v1/admin/metrics': envelope(metrics()),
    '/api/v1/admin/backups': backups(),
    ...routes,
  })
  renderPage(<SystemTestPage />, { role: 'SUPER_ADMIN' }, { at })
  return fetchMock
}

const tab = (name: string) => userEvent.click(within(screen.getByRole('navigation', { name: 'System navigation' })).getByRole('link', { name }))

describe('System Health', () => {
  it.each([
    ['/?tab=health', 'Health checks'],
    ['/?tab=maintenance', 'Maintenance'],
    ['/?tab=unknown', 'Overview'],
    ['/?tab=overview', 'Overview'],
  ])('selects %s without a tab bar', async (at, heading) => {
    renderSystem({}, at)
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('fetches each tab only when it is opened', async () => {
    const fetchMock = renderSystem()
    expect(await screen.findByText('1.4.0')).toBeInTheDocument()
    expect(queriesFor(fetchMock, '/api/v1/admin/system')).toHaveLength(1)
    expect(queriesFor(fetchMock, '/api/v1/admin/backups')).toHaveLength(0)
    expect(screen.getByText(/^Updated /)).toBeInTheDocument()

    await tab('Backups')
    expect(await screen.findByRole('row', { name: /app-20261208-0300-auto\.db/ })).toHaveTextContent('512 KB')
    expect(queriesFor(fetchMock, '/api/v1/admin/backups')).toHaveLength(1)

    await tab('Performance')
    await screen.findByRole('table', { name: 'API timings per route' })
    expect(queriesFor(fetchMock, '/api/v1/admin/system')).toHaveLength(2)

    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => expect(queriesFor(fetchMock, '/api/v1/admin/system')).toHaveLength(3))
  })

  it('shows summaries on overview and job states under health checks', async () => {
    renderSystem()
    expect(await screen.findByText('1 d 2 h')).toBeInTheDocument()
    expect(screen.getByText('sqlite, 2 ms')).toBeInTheDocument()
    expect(screen.getByText('1 of 4 jobs failing')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Background jobs' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Maintenance mode' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Review health checks' }))
    const job = (name: string) => screen.getByRole('row', { name: new RegExp(name) })
    expect(job('cleanup')).toHaveTextContent('OK')
    expect(job('email_delivery')).toHaveTextContent('Failing')
    expect(job('email_delivery')).toHaveTextContent('SMTPConnectError')
    expect(job('database_backup')).toHaveTextContent('Running')
    expect(job('audit_retention')).toHaveTextContent('Not run yet')
  })

  it('places the four signals before summaries and compact labeled server information', async () => {
    renderSystem()
    const signals = await screen.findByRole('region', { name: 'Last 5 minutes' })
    const info = await screen.findByRole('region', { name: 'Server information' })
    const summaryLinks = ['Review health checks', 'Review maintenance', 'Review backups'].map((name) => screen.getByRole('link', { name }))
    expect(signals.querySelectorAll('section')).toHaveLength(4)
    for (const link of summaryLinks) {
      expect(signals.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(link.compareDocumentPosition(info) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    expect(within(info).getAllByRole('term').map((term) => term.textContent)).toEqual(['Version', 'Uptime', 'Environment', 'Database'])
    expect(info).toHaveTextContent('1.4.0')
    expect(info).toHaveTextContent('Platform 0.3.0')
    expect(info).toHaveTextContent('1 d 2 h')
    expect(info).toHaveTextContent('Started')
    expect(info).toHaveTextContent('production')
    expect(info).toHaveTextContent('Python 3.13.1')
    expect(info).toHaveTextContent('Up')
    expect(info).toHaveTextContent('sqlite, 2 ms')
    expect(info).toHaveTextContent('Modules: audit')
  })

  it('shows database failure without inventing latency', async () => {
    renderSystem({ '/api/v1/admin/system': envelope(status({ database: { dialect: 'sqlite', up: false, latencyMs: null } })) })
    const info = await screen.findByRole('region', { name: 'Server information' })
    expect(within(info).getByText('Down')).toBeInTheDocument()
    expect(within(info).getByText('sqlite')).toBeInTheDocument()
  })

  it('hides the modules line when none are enabled', async () => {
    renderSystem({ '/api/v1/admin/system': envelope(status({ modules: [] })) })
    expect(await screen.findByText('1.4.0')).toBeInTheDocument()
    expect(screen.queryByText('No optional modules')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Modules:/)).not.toBeInTheDocument()
  })

  it('lists enabled modules on overview', async () => {
    renderSystem({ '/api/v1/admin/system': envelope(status({ modules: ['audit', 'email'] })) })
    expect(await screen.findByText('Modules: audit, email')).toBeInTheDocument()
  })

  it('asks before turning maintenance on, then sends the message', async () => {
    let body: unknown
    const fetchMock = renderSystem({
      '/api/v1/admin/maintenance': async (request) => {
        body = await request.json()
        return envelope({ enabled: true, message: 'Back at 18:00', since: new Date().toISOString(), changedBy: 'alice' }, 'Maintenance mode is on')
      },
    })

    await tab('Maintenance')
    const toggle = await screen.findByRole('switch', { name: 'Maintenance mode' })
    expect(screen.getByText(/unsaved draft/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Message for users'), 'Back at 18:00')

    await userEvent.click(toggle)
    const dialog = await screen.findByRole('alertdialog', { name: 'Turn on maintenance mode?' })
    expect(dialog).toHaveTextContent('Only administrators will be able to use the app')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(fetchMock.mock.calls.some(([request]) => request.method === 'PUT')).toBe(false)
    expect(toggle).not.toBeChecked()

    await userEvent.click(toggle)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Turn on' }))
    expect(await screen.findByText('Maintenance mode is on')).toBeInTheDocument()
    expect(body).toEqual({ enabled: true, message: 'Back at 18:00' })
    expect(toggle).toBeChecked()
    expect(screen.getByText(/Changed by alice since/)).toBeInTheDocument()
  })

  it('discards an off-mode draft when leaving Maintenance without sending it', async () => {
    const fetchMock = renderSystem({}, '/?tab=maintenance')
    await userEvent.type(await screen.findByLabelText('Message for users'), 'Draft message')
    expect(screen.getByText(/leaving the Maintenance section discards it/)).toBeInTheDocument()
    await tab('Overview')
    await screen.findByText('1.4.0')
    await tab('Maintenance')
    expect(await screen.findByLabelText('Message for users')).toHaveValue('')
    expect(fetchMock.mock.calls.some(([request]) => request.method === 'PUT')).toBe(false)
  })

  it('updates the message without a confirmation when maintenance is already on', async () => {
    let body: unknown
    renderSystem({
      '/api/v1/admin/system': envelope(status({ maintenance: { enabled: true, message: 'Old', since: ago(HOUR), changedBy: 'alice' } })),
      '/api/v1/admin/maintenance': async (request) => {
        body = await request.json()
        return envelope({ enabled: true, message: 'New', since: ago(HOUR), changedBy: 'alice' }, 'Message updated')
      },
    }, '/?tab=maintenance')
    const field = await screen.findByLabelText('Message for users')
    expect(screen.queryByText(/unsaved draft/)).not.toBeInTheDocument()
    await userEvent.clear(field)
    await userEvent.type(field, 'New')
    await userEvent.click(screen.getByRole('button', { name: 'Update message' }))
    expect(await screen.findByText('Message updated')).toBeInTheDocument()
    expect(body).toEqual({ enabled: true, message: 'New' })
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('sorts routes busiest first and highlights a slow p95', async () => {
    renderSystem()
    await screen.findByText('1.4.0')
    await tab('Performance')
    const table = await screen.findByRole('table', { name: 'API timings per route' })
    const rows = within(table).getAllByRole('rowheader')
    expect(rows.map((row) => row.textContent)).toEqual(['GET /api/v1/meta', 'GET /api/v1/admin/users'])
    expect(screen.getByRole('row', { name: /admin\/users/ })).toHaveTextContent(/1\.5 s\s*\(slow\)/)
    expect(screen.getByText(/reset/i, { selector: 'p' })).toBeInTheDocument()
  })

  it('lists recent errors with a copyable request ID, or says there are none', async () => {
    renderSystem({
      '/api/v1/admin/system': envelope(
        status({ recentErrors: [{ at: ago(60_000), requestId: 'req-42', method: 'POST', route: '/api/v1/admin/users', error: 'KeyError' }] }),
      ),
    })
    const user = userEvent.setup()
    await screen.findByText('1.4.0')
    await tab('Errors')
    const row = await screen.findByRole('row', { name: /KeyError/ })
    expect(row).toHaveTextContent('req-42')
    await user.click(within(row).getByRole('button', { name: 'Copy request ID req-42' }))
    expect(await navigator.clipboard.readText()).toBe('req-42')
    expect(screen.getByText(/Open the request ID to see its lines in Logs/)).toBeInTheDocument()
  })

  it('shows a friendly empty state when there are no errors', async () => {
    renderSystem()
    await screen.findByText('1.4.0')
    await tab('Errors')
    expect(await screen.findByText('No errors since the last restart')).toBeInTheDocument()
  })

  it('backs up on request and explains restore', async () => {
    let posted = 0
    renderSystem({
      '/api/v1/admin/backups': (request) => {
        if (request.method === 'POST') {
          posted += 1
          return { ...envelope({ name: 'x.db', kind: 'manual', createdAt: new Date().toISOString(), sizeBytes: 1024 }, 'Backup created'), status: 201 }
        }
        return backups()
      },
    })
    await screen.findByText('1.4.0')
    await tab('Backups')
    await userEvent.click(await screen.findByRole('button', { name: 'Back up now' }))
    expect(await screen.findByText('Backup created')).toBeInTheDocument()
    expect(posted).toBe(1)
    expect(screen.getByText('.venv\\Scripts\\python -m app.manage restore --name <file>')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy restore command' })).toBeInTheDocument()
    expect(screen.getByText('Everyone must sign in again; changes made after the backup are lost.')).toBeInTheDocument()
  })

  it.each([
    [errorResponse(409, 'BACKUP_BUSY', 'A backup is already running. Try again in a moment.'), 'A backup is already running. Try again in a moment.'],
    [{ ...errorResponse(429, 'RATE_LIMITED', 'Too many requests'), headers: { 'Retry-After': '20' } }, 'Too many requests. Try again in 20 seconds.'],
  ])('shows why a backup was refused and keeps the button usable (%#)', async (refusal, message) => {
    renderSystem({ '/api/v1/admin/backups': (request) => (request.method === 'POST' ? refusal : backups()) })
    await screen.findByText('1.4.0')
    await tab('Backups')
    const button = await screen.findByRole('button', { name: 'Back up now' })
    await userEvent.click(button)
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(button).toBeEnabled()
  })

  it('explains when the database is backed up by its own procedure', async () => {
    renderSystem({ '/api/v1/admin/backups': backups(false), '/api/v1/admin/system': envelope(status({ backupsAvailable: false, latestBackup: null })) })
    await screen.findByText('1.4.0')
    await tab('Backups')
    expect(await screen.findByText('Backups are not available here')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back up now' })).not.toBeInTheDocument()
  })

  it('shows a load failure with retry', async () => {
    let attempts = 0
    renderSystem({ '/api/v1/admin/system': () => (++attempts === 1 ? errorResponse(500, 'INTERNAL_ERROR', 'Server error') : envelope(status())) })
    expect(await screen.findByRole('alert')).toHaveTextContent('Server error')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('1.4.0')).toBeInTheDocument()
  })
})
