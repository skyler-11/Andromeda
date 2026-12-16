import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'

import { EnabledModulesContext } from '@/platform/registry/enabledModules'
import { errorResponse, stubApi } from '@/test/api'
import { queriesFor, renderPage } from '@/test/render'

import { RequestDetailPage } from './RequestDetail.view'
import { RequestsPage } from './Requests.view'
import { BOBS_REQUEST, requestItem, requestPage, saved } from './requests.test-data'

const LIST_PATH = '/api/v1/requests'

function renderRequests(role: string, at = '/requests', modules: string[] = []) {
  return renderPage(
    <EnabledModulesContext value={modules}>
      <Routes>
        <Route path="/requests" element={<RequestsPage />} />
        <Route path="/requests/:requestId" element={<RequestDetailPage />} />
      </Routes>
    </EnabledModulesContext>,
    { role },
    { at },
  )
}

const lastQuery = (fetchMock: ReturnType<typeof stubApi>) => queriesFor(fetchMock, LIST_PATH).at(-1)

describe('Requests list', () => {
  it('shows a USER only their own requests: no review tab, no search, even from a review link', async () => {
    const fetchMock = stubApi({ [LIST_PATH]: requestPage([requestItem()]) })
    renderRequests('USER', '/requests?scope=all&search=bob')

    const row = await screen.findByRole('row', { name: /New laptop/ })
    expect(row).toHaveTextContent('Pending')
    expect(within(row).getByRole('link', { name: 'New laptop' })).toHaveAttribute('href', '/requests/7')
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'To review' })).not.toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Requester' })).not.toBeInTheDocument()
    expect(lastQuery(fetchMock)?.get('scope')).toBe('mine')
    expect(lastQuery(fetchMock)?.has('search')).toBe(false)
  })

  it('opens the review tab from the dashboard link, then searches, pages and switches tab', async () => {
    const fetchMock = stubApi({
      [LIST_PATH]: (request) => {
        const scope = new URL(request.url).searchParams.get('scope')
        return scope === 'all' ? requestPage([BOBS_REQUEST], { totalPages: 2, total: 26 }) : requestPage([requestItem()])
      },
    })
    renderRequests('ADMIN', '/requests?scope=all&status=pending')

    expect(await screen.findByRole('tab', { name: 'To review' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByRole('row', { name: /Database access/ })).toHaveTextContent('Bob Roe')
    expect(screen.getByLabelText('Status')).toHaveValue('pending')
    expect(lastQuery(fetchMock)?.get('scope')).toBe('all')
    expect(lastQuery(fetchMock)?.get('status')).toBe('pending')

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'bob')
    await waitFor(() => expect(lastQuery(fetchMock)?.get('search')).toBe('bob'))
    expect(lastQuery(fetchMock)?.get('status')).toBe('pending')

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(lastQuery(fetchMock)?.get('page')).toBe('2'))
    expect(lastQuery(fetchMock)?.get('search')).toBe('bob')

    await userEvent.click(screen.getByRole('tab', { name: 'My requests' }))
    expect(await screen.findByRole('row', { name: /New laptop/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'My requests' })).toHaveAttribute('aria-selected', 'true')
    expect(lastQuery(fetchMock)?.get('scope')).toBe('mine')
    expect(lastQuery(fetchMock)?.has('status')).toBe(false)
    expect(lastQuery(fetchMock)?.get('page')).toBe('1')
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('filters by status and offers a first request when there are none', async () => {
    const fetchMock = stubApi({ [LIST_PATH]: requestPage([]) })
    renderRequests('USER')

    expect(await screen.findByText('No requests yet')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'rejected')
    await waitFor(() => expect(lastQuery(fetchMock)?.get('status')).toBe('rejected'))
    expect(await screen.findByText('No requests match these filters.')).toBeInTheDocument()
  })

  it('shows a failed list with a retry', async () => {
    let attempt = 0
    stubApi({ [LIST_PATH]: () => (++attempt === 1 ? errorResponse(500, 'INTERNAL_ERROR', 'Server error') : requestPage([requestItem()])) })
    renderRequests('USER')

    expect(await screen.findByText('Server error')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('row', { name: /New laptop/ })).toBeInTheDocument()
  })
})

describe('New request form', () => {
  it('validates, sends the trimmed body, shows the server message and opens the request', async () => {
    const bodies: unknown[] = []
    const created = requestItem({ id: 9, title: 'Training course', category: 'training', details: 'Two days' })
    stubApi({
      [LIST_PATH]: async (request) => {
        if (request.method === 'GET') return requestPage([])
        bodies.push(await request.json())
        return saved(created, 'Request submitted', 201)
      },
      '/api/v1/requests/9': saved(created, 'Request'),
    })
    renderRequests('USER')
    await screen.findByText('No requests yet')

    await userEvent.click(screen.getAllByRole('button', { name: 'New request' })[0] as HTMLElement)
    const dialog = await screen.findByRole('dialog', { name: 'New request' })
    const title = within(dialog).getByLabelText(/Title/)
    const category = within(dialog).getByLabelText(/Category/)
    expect(title).toHaveFocus()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit request' }))
    expect(title).toHaveAccessibleDescription('Enter a title.')
    expect(category).toHaveAccessibleDescription('Choose a category.')
    await waitFor(() => expect(title).toHaveFocus())
    expect(bodies).toHaveLength(0)

    await userEvent.type(title, '  Training course  ')
    await userEvent.selectOptions(category, 'training')
    await userEvent.type(within(dialog).getByLabelText(/Details/), 'Two days')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit request' }))

    expect(await screen.findByText('Request submitted')).toBeInTheDocument()
    expect(bodies).toEqual([{ title: 'Training course', category: 'training', details: 'Two days' }])
    expect(await screen.findByRole('heading', { level: 1, name: 'Training course' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the draft when closed, and shows a field the server refused on that field', async () => {
    stubApi({
      [LIST_PATH]: (request) =>
        request.method === 'GET'
          ? requestPage([])
          : {
              status: 422,
              body: {
                ...errorResponse(422, 'VALIDATION_FAILED', 'The request is invalid').body,
                error: { type: 'ValidationError', title: 'Unprocessable', errorCode: 'VALIDATION_FAILED', details: [{ loc: ['body', 'title'], msg: 'x', type: 'string_too_long' }] },
              },
            },
    })
    renderRequests('USER')
    await screen.findByText('No requests yet')
    const open = screen.getAllByRole('button', { name: 'New request' })[0] as HTMLElement

    await userEvent.click(open)
    let dialog = await screen.findByRole('dialog', { name: 'New request' })
    await userEvent.type(within(dialog).getByLabelText(/Title/), 'Desk')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await userEvent.click(open)
    dialog = await screen.findByRole('dialog', { name: 'New request' })
    expect(within(dialog).getByLabelText(/Title/)).toHaveValue('Desk')
    await userEvent.selectOptions(within(dialog).getByLabelText(/Category/), 'equipment')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit request' }))

    await waitFor(() => expect(within(dialog).getByLabelText(/Title/)).toHaveAccessibleDescription('Check this field.'))
    expect(within(dialog).getByLabelText(/Title/)).toHaveValue('Desk')
  })

  it('offers the Excel import only when the spreadsheet_import module is on', async () => {
    stubApi({ [LIST_PATH]: requestPage([requestItem()]) })
    renderRequests('USER', '/requests', ['spreadsheet_import'])

    expect(await screen.findByRole('link', { name: 'Import from Excel' })).toHaveAttribute('href', '/imports/requests')
  })

  it('hides the Excel import when the module is off', async () => {
    stubApi({ [LIST_PATH]: requestPage([requestItem()]) })
    renderRequests('USER')

    await screen.findByRole('row', { name: /New laptop/ })
    expect(screen.queryByRole('link', { name: 'Import from Excel' })).not.toBeInTheDocument()
  })
})
