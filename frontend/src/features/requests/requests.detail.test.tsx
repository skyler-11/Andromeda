import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'

import { envelope, errorResponse, stubApi } from '@/test/api'
import { renderPage } from '@/test/render'

import type { RequestItem } from './requests.api'
import { RequestDetailPage } from './RequestDetail.view'
import { BOBS_REQUEST, requestItem, saved } from './requests.test-data'

function renderDetail(role: string, id: number | string) {
  return renderPage(
    <Routes>
      <Route path="/requests/:requestId" element={<RequestDetailPage />} />
    </Routes>,
    { role },
    { at: `/requests/${id}` },
  )
}

/** Serves `current` for the detail and records each action's body; `answer` decides the reply. */
function stubDetail(initial: RequestItem, answer: (action: string, body: unknown) => { status?: number; body: unknown }) {
  let current = initial
  const calls: { action: string; body: unknown }[] = []
  const base = `/api/v1/requests/${initial.id}`
  const action = (name: string) => async (request: Request) => {
    const body = request.headers.get('content-type')?.includes('json') ? await request.json().catch(() => undefined) : undefined
    calls.push({ action: name, body })
    const reply = answer(name, body)
    const data = (reply.body as { data?: RequestItem }).data
    if (reply.status === undefined || reply.status < 400) current = data ?? current
    return reply
  }
  const fetchMock = stubApi({
    [base]: () => envelope(current),
    [`${base}/cancel`]: action('cancel'),
    [`${base}/approve`]: action('approve'),
    [`${base}/reject`]: action('reject'),
  })
  return {
    calls,
    fetchMock,
    replace: (next: RequestItem) => {
      current = next
    },
  }
}

const decided = (status: 'approved' | 'rejected', note: string | null): RequestItem => ({
  ...BOBS_REQUEST,
  status,
  decidedBy: 'Alice Doe',
  decisionNote: note,
  decidedAt: '2026-03-02T10:00:00Z',
  canDecide: false,
})

describe('Request detail', () => {
  it('shows a summary and a timeline beside the request, with the open step last while pending', async () => {
    stubApi({ '/api/v1/requests/7': envelope(requestItem({ id: 7 })) })
    renderPage(
      <Routes>
        <Route path="/requests/:requestId" element={<RequestDetailPage />} />
      </Routes>,
      {},
      { at: '/requests/7' },
    )
    const timeline = await screen.findByRole('list', { name: 'Timeline' })
    const steps = within(timeline).getAllByRole('listitem')
    expect(steps.map((step) => step.querySelector('p')?.textContent)).toEqual([expect.stringMatching(/^Submitted by /), 'Waiting for review'])
    expect(steps[0]?.querySelector('time')).toHaveAttribute('dateTime', '2026-03-01T09:00:00Z')
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument()
  })

  it('lets the owner cancel a pending request after confirming, and shows no decision actions', async () => {
    const cancelled = requestItem({ status: 'cancelled', canCancel: false })
    const { calls } = stubDetail(requestItem(), () => saved(cancelled, 'Request cancelled'))
    renderDetail('USER', 7)

    expect(await screen.findByRole('heading', { level: 1, name: 'New laptop' })).toBeInTheDocument()
    expect(screen.getByText('Waiting for an administrator to decide.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Cancel request' }))
    await userEvent.click(within(await screen.findByRole('alertdialog', { name: 'Cancel this request?' })).getByRole('button', { name: 'Keep request' }))
    expect(calls).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: 'Cancel request' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel request' }))
    expect(await screen.findByText('Request cancelled')).toBeInTheDocument()
    expect(calls.map((call) => call.action)).toEqual(['cancel'])
    expect(await screen.findByText('Cancelled by the requester.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel request' })).not.toBeInTheDocument()
  })

  it('offers no cancel on someone else\'s request; a reviewer approves with an optional note', async () => {
    const { calls } = stubDetail(BOBS_REQUEST, () => saved(decided('approved', null), 'Request approved'))
    renderDetail('ADMIN', 8)

    await screen.findByRole('heading', { level: 1, name: 'Database access' })
    expect(screen.getByText('Bob Roe')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel request' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
    const dialog = await screen.findByRole('dialog', { name: 'Approve request' })
    expect(within(dialog).getByLabelText('Note (optional)')).toHaveFocus()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))

    expect(await screen.findByText('Request approved')).toBeInTheDocument()
    expect(calls).toEqual([{ action: 'approve', body: { note: null } }])
    // Said in the decision card and as the last step of the timeline.
    expect(await screen.findAllByText('Approved by Alice Doe', { exact: false })).toHaveLength(2)
    expect(within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem').at(-1)).toHaveTextContent('Approved by Alice Doe')
    expect(screen.getByText('No note.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('requires a reason to reject, and shows the reason afterwards', async () => {
    const { calls } = stubDetail(BOBS_REQUEST, (_, body) => saved(decided('rejected', (body as { note: string }).note), 'Request rejected'))
    renderDetail('ADMIN', 8)

    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reject request' })
    const reason = within(dialog).getByLabelText(/Reason/)
    await userEvent.type(reason, '   ')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }))
    expect(reason).toHaveAttribute('aria-invalid', 'true')
    expect(reason).toHaveAccessibleDescription('Give a reason when rejecting a request.')
    expect(reason).toHaveFocus()
    expect(calls).toHaveLength(0)

    await userEvent.clear(reason)
    await userEvent.type(reason, '  No budget this quarter ')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }))

    expect(await screen.findByText('Request rejected')).toBeInTheDocument()
    expect(calls).toEqual([{ action: 'reject', body: { note: 'No budget this quarter' } }])
    // Said in the decision card and as the last step of the timeline.
    expect(await screen.findAllByText('Rejected by Alice Doe', { exact: false })).toHaveLength(2)
    expect(within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem').at(-1)).toHaveTextContent('Rejected by Alice Doe')
    expect(screen.getByText('No budget this quarter')).toBeInTheDocument()
  })

  it("shows the server's REQUEST_NOTE_REQUIRED on the reason field", async () => {
    stubDetail(BOBS_REQUEST, () => errorResponse(400, 'REQUEST_NOTE_REQUIRED', 'Give a reason when rejecting a request'))
    renderDetail('ADMIN', 8)

    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reject request' })
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'x')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }))

    await waitFor(() => expect(within(dialog).getByLabelText(/Reason/)).toHaveAccessibleDescription('Give a reason when rejecting a request'))
    expect(screen.getByRole('dialog', { name: 'Reject request' })).toBeInTheDocument()
  })

  it('reloads a request someone else decided meanwhile, and says so', async () => {
    const stub = stubDetail(BOBS_REQUEST, () => {
      stub.replace({ ...decided('approved', 'Done'), decidedBy: 'Carol Poe' })
      return errorResponse(409, 'REQUEST_NOT_PENDING', 'Only pending requests can be changed; this one has already been decided')
    })
    renderDetail('ADMIN', 8)

    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve' }))

    expect(await screen.findByText(/already been decided/)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // Said in the decision card and as the last step of the timeline.
    expect(await screen.findAllByText('Approved by Carol Poe', { exact: false })).toHaveLength(2)
    expect(within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem').at(-1)).toHaveTextContent('Approved by Carol Poe')
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('explains to a reviewer why they cannot decide their own request', async () => {
    stubDetail(requestItem(), () => ({ body: {} }))
    renderDetail('ADMIN', 7)
    expect(await screen.findByText(/cannot decide on your own request/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel request' })).toBeInTheDocument()
  })

  it('closes the dialog on REQUEST_OWN_DECISION with the server message', async () => {
    stubDetail(BOBS_REQUEST, () => errorResponse(403, 'REQUEST_OWN_DECISION', 'You cannot decide on your own request; ask another administrator'))
    renderDetail('ADMIN', 8)

    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve' }))
    expect(await screen.findByText(/ask another administrator/)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows a friendly not-found for an unknown or hidden request, and for an impossible id', async () => {
    const fetchMock = stubApi({ '/api/v1/requests/99': errorResponse(404, 'REQUEST_NOT_FOUND', 'The request was not found') })
    renderDetail('USER', 99)
    expect(await screen.findByRole('heading', { level: 1, name: 'Request not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to requests' })).toHaveAttribute('href', '/requests')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does not ask the server about an id that cannot exist', async () => {
    const fetchMock = stubApi({})
    renderDetail('USER', 'abc')
    expect(await screen.findByRole('heading', { level: 1, name: 'Request not found' })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
