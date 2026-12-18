import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { configureCsrf } from '@/platform/api/client'
import { envelope, errorResponse, stubApi } from '@/test/api'
import { queriesFor, renderPage } from '@/test/render'

import type { OutboxItem } from './email.api'
import { EmailOutboxPage } from './EmailOutbox.view'

const OUTBOX_PATH = '/api/v1/email/outbox'

const failed: OutboxItem = {
  id: 4,
  createdAt: '2026-03-01T02:30:00Z',
  recipients: ['bea@example.test'],
  subject: 'Welcome',
  status: 'failed',
  attempts: 5,
  nextAttemptAt: '2026-03-01T06:30:00Z',
  sentAt: null,
  lastError: 'Connection refused by localhost:2525 after several attempts',
}

const sent: OutboxItem = { ...failed, id: 3, subject: 'Report', status: 'sent', attempts: 1, sentAt: '2026-03-01T02:31:00Z', lastError: null }

function outboxPage(items: OutboxItem[]) {
  return envelope({ items, page: 1, pageSize: 25, total: items.length, totalPages: items.length ? 1 : 0 })
}

afterEach(() => {
  configureCsrf(undefined)
  document.cookie = 'test_csrf=; Max-Age=0; Path=/'
})

describe('Email outbox page', () => {
  it('prevents retrying a stale row while a different status loads', async () => {
    let finish!: () => void
    const pending = new Promise<void>((resolve) => { finish = resolve })
    stubApi({
      [OUTBOX_PATH]: async (request) => {
        if (!new URL(request.url).searchParams.has('status')) return outboxPage([failed])
        await pending
        return outboxPage([sent])
      },
    })
    renderPage(<EmailOutboxPage />)
    const retry = await screen.findByRole('button', { name: 'Retry "Welcome"' })
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'sent')
    expect(await screen.findByText('Updating results…')).toBeVisible()
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true')
    expect(retry).toBeDisabled()
    finish()
    await screen.findByRole('row', { name: /Report/ })
    expect(screen.queryByText('Updating results…')).not.toBeInTheDocument()
  })

  it('lists messages and filters by status', async () => {
    const fetchMock = stubApi({ [OUTBOX_PATH]: outboxPage([failed, sent]) })
    renderPage(<EmailOutboxPage />)

    const failedRow = await screen.findByRole('row', { name: /Welcome/ })
    expect(failedRow).toHaveTextContent('Failed')
    expect(failedRow).toHaveTextContent('Connection refused')
    expect(within(failedRow).getByRole('button', { name: 'Retry "Welcome"' })).toBeInTheDocument()
    const sentRow = screen.getByRole('row', { name: /Report/ })
    expect(sentRow).toHaveTextContent('Sent')
    expect(within(sentRow).queryByRole('button')).not.toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'failed')
    await waitFor(() => expect(queriesFor(fetchMock, OUTBOX_PATH).at(-1)?.get('status')).toBe('failed'))
    expect(queriesFor(fetchMock, OUTBOX_PATH).at(-1)?.get('page')).toBe('1')
  })

  it('sends a test email to the prefilled address, confirms and refreshes', async () => {
    let body: unknown
    const fetchMock = stubApi({
      [OUTBOX_PATH]: outboxPage([]),
      '/api/v1/email/test': async (request) => {
        body = await request.json()
        return { status: 202, body: { status: 'success', code: 202, message: 'Test email queued', data: null } }
      },
    })
    renderPage(<EmailOutboxPage />, { email: 'alice@example.test' })
    await screen.findByText('No emails match this filter.')

    await userEvent.click(screen.getByRole('button', { name: 'Send test email' }))
    const dialog = await screen.findByRole('dialog', { name: 'Send test email' })
    expect(within(dialog).getByLabelText('Recipient address')).toHaveValue('alice@example.test')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }))

    expect(await screen.findByText('Test email queued for alice@example.test.')).toBeInTheDocument()
    expect(body).toEqual({ to: 'alice@example.test' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(queriesFor(fetchMock, OUTBOX_PATH)).toHaveLength(2))
  })

  it('shows an invalid address on the field and other failures as a toast', async () => {
    let attempt = 0
    stubApi({
      [OUTBOX_PATH]: outboxPage([]),
      '/api/v1/email/test': () =>
        ++attempt === 1 ? errorResponse(422, 'VALIDATION_FAILED', 'The request is invalid') : errorResponse(500, 'INTERNAL_ERROR', 'Server error'),
    })
    renderPage(<EmailOutboxPage />)
    await screen.findByText('No emails match this filter.')

    await userEvent.click(screen.getByRole('button', { name: 'Send test email' }))
    const dialog = await screen.findByRole('dialog', { name: 'Send test email' })
    const address = within(dialog).getByLabelText('Recipient address')
    expect(address).toHaveValue('')
    await userEvent.type(address, 'not-an-address')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }))

    await waitFor(() => expect(address).toHaveAttribute('aria-invalid', 'true'))
    expect(address).toHaveAccessibleDescription('Enter a valid email address.')
    expect(address).toHaveValue('not-an-address')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Server error')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Send test email' })).toBeInTheDocument()
  })

  it('retries a failed message only after confirmation', async () => {
    configureCsrf({ csrfCookie: 'test_csrf', csrfHeader: 'X-CSRF-Token' })
    document.cookie = 'test_csrf=test-token; Path=/'
    let current = failed
    const retries: (string | null)[] = []
    const fetchMock = stubApi({
      [OUTBOX_PATH]: () => outboxPage([current]),
      '/api/v1/email/outbox/4/retry': (request) => {
        retries.push(request.headers.get('X-CSRF-Token'))
        current = { ...failed, status: 'pending', attempts: 0 }
        return envelope(current)
      },
    })
    renderPage(<EmailOutboxPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Retry "Welcome"' }))
    await userEvent.click(within(await screen.findByRole('alertdialog', { name: 'Retry this email?' })).getByRole('button', { name: 'Cancel' }))
    expect(retries).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: 'Retry "Welcome"' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('Email queued for another attempt.')).toBeInTheDocument()
    expect(retries).toEqual(['test-token'])
    expect(await screen.findByRole('row', { name: /Welcome/ })).toHaveTextContent('Pending')
    expect(queriesFor(fetchMock, OUTBOX_PATH).length).toBeGreaterThanOrEqual(2)
  })
})
