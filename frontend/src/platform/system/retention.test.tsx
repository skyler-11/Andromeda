import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { envelope, errorResponse, stubApi, testUser } from '@/test/api'
import { renderPage } from '@/test/render'

import { SystemHealthPage } from './SystemHealth.view'

const FILES = '/api/v1/admin/logs/files'
const PURGE = '/api/v1/admin/logs/purge'
const DAY = 24 * 3600 * 1000

const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString()
/** A native date value N days back in local time, as the browser's date input gives it. */
function dateValue(days: number): string {
  const date = new Date(Date.now() - days * DAY)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const files = (available = true) =>
  envelope({
    available,
    files: available
      ? [
          { name: 'app.log', sizeBytes: 2048, modifiedAt: daysAgo(0), active: true },
          { name: 'app.log.1', sizeBytes: 10 * 1024 * 1024, modifiedAt: daysAgo(20), active: false },
          { name: 'app.log.2', sizeBytes: 10 * 1024 * 1024, modifiedAt: daysAgo(40), active: false },
        ]
      : [],
  })

function renderRetention(routes: Parameters<typeof stubApi>[0] = {}) {
  const fetchMock = stubApi({ '/api/v1/auth/me': envelope(testUser({ role: 'SUPER_ADMIN' })), [FILES]: files(), ...routes })
  renderPage(<SystemHealthPage />, { role: 'SUPER_ADMIN' }, { at: '/?tab=retention' })
  return fetchMock
}

async function chooseCutoff(days: number) {
  const flow = await screen.findByRole('region', { name: 'Delete old log files' })
  await userEvent.type(within(flow).getByLabelText('Delete everything before'), dateValue(days))
  await userEvent.click(within(flow).getByRole('button', { name: 'Review' }))
  return flow
}

describe('System health → Retention, log files', () => {
  it('lists the files with the active one marked', async () => {
    renderRetention()
    const table = await screen.findByRole('table', { name: 'Log files' })
    expect(within(table).getByRole('row', { name: /app\.log\s*Active/ })).toHaveTextContent('2 KB')
    expect(screen.getByText('3 files, 20 MB in total.')).toBeInTheDocument()
  })

  it('deletes in three steps, and only after DELETE is typed', async () => {
    let body: unknown
    renderRetention({
      [PURGE]: async (request) => {
        body = await request.json()
        return envelope({ deleted: ['app.log.2'], freedBytes: 10 * 1024 * 1024 }, 'Log files deleted')
      },
    })
    const flow = await chooseCutoff(30)

    // Step 2: what goes; the active file and newer rotated files stay.
    expect(within(flow).getByText('1 file (10 MB) will be deleted:')).toBeInTheDocument()
    expect(within(flow).getByText('app.log.2')).toBeInTheDocument()
    expect(within(flow).queryByText('app.log.1')).not.toBeInTheDocument()
    expect(within(flow).getByRole('button', { name: 'Export lines first (CSV)' })).toBeInTheDocument()
    await userEvent.click(within(flow).getByRole('button', { name: 'Continue' }))

    // Step 3: the button waits for the exact word.
    const remove = within(flow).getByRole('button', { name: 'Delete' })
    const confirm = within(flow).getByLabelText('Type DELETE to confirm')
    expect(remove).toBeDisabled()
    await userEvent.type(confirm, 'delete')
    expect(remove).toBeDisabled()
    await userEvent.clear(confirm)
    await userEvent.type(confirm, 'DELETE')
    expect(remove).toBeEnabled()
    await userEvent.click(remove)

    expect(await within(flow).findByRole('status')).toHaveTextContent('Deleted 1 file and freed 10 MB.')
    const sent = body as { before: string; confirm: string }
    expect(sent.confirm).toBe('DELETE')
    // Midnight at the start of the chosen local day, sent as UTC.
    const [year, month, day] = dateValue(30).split('-').map(Number)
    expect(sent.before).toBe(new Date(year ?? 0, (month ?? 1) - 1, day).toISOString())
    // Back to step 1 for another clean-up.
    expect(within(flow).getByLabelText('Delete everything before')).toHaveValue('')
  })

  it('does not continue when nothing is old enough', async () => {
    renderRetention()
    const flow = await chooseCutoff(60)
    expect(within(flow).getByText(/No rotated log file was last written before the cut-off/)).toBeInTheDocument()
    expect(within(flow).getByRole('button', { name: 'Continue' })).toBeDisabled()
    await userEvent.click(within(flow).getByRole('button', { name: 'Back' }))
    expect(within(flow).getByLabelText('Delete everything before')).toBeInTheDocument()
  })

  it('asks for a date that is not in the future', async () => {
    renderRetention()
    const flow = await screen.findByRole('region', { name: 'Delete old log files' })
    await userEvent.click(within(flow).getByRole('button', { name: 'Review' }))
    expect(within(flow).getByText('Choose a date.')).toBeInTheDocument()
    await userEvent.type(within(flow).getByLabelText('Delete everything before'), dateValue(-2))
    await userEvent.click(within(flow).getByRole('button', { name: 'Review' }))
    expect(within(flow).getByText('Choose today or an earlier date.')).toBeInTheDocument()
  })

  it('shows a refused purge with its reference and stays on the last step', async () => {
    renderRetention({ [PURGE]: errorResponse(400, 'PURGE_NOT_CONFIRMED', 'Type DELETE to confirm.') })
    const flow = await chooseCutoff(30)
    await userEvent.click(within(flow).getByRole('button', { name: 'Continue' }))
    await userEvent.type(within(flow).getByLabelText('Type DELETE to confirm'), 'DELETE')
    await userEvent.click(within(flow).getByRole('button', { name: 'Delete' }))
    expect(await within(flow).findByRole('alert')).toHaveTextContent('Type DELETE to confirm.')
    expect(within(flow).getByRole('button', { name: 'Delete' })).toBeEnabled()
  })

  it('downloads an export up to the cut-off through a plain link', async () => {
    const clicks: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.href)
    })
    renderRetention()
    const flow = await chooseCutoff(30)
    await userEvent.click(within(flow).getByRole('button', { name: 'Export lines first (JSON Lines)' }))
    await waitFor(() => expect(clicks).toHaveLength(1))
    const url = new URL(clicks[0] ?? '')
    expect(url.pathname).toBe('/api/v1/admin/logs/export')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ format: 'jsonl', level: 'debug' })
    expect(url.searchParams.get('until')).toMatch(/Z$/)
  })

  it('explains when the server writes no log files', async () => {
    renderRetention({ [FILES]: files(false) })
    expect(await screen.findByText('Logs are not written to a file')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Delete old log files' })).not.toBeInTheDocument()
  })
})
