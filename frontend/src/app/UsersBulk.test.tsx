import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openUserAction } from '@/test/userActions'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Role } from '@/platform/auth/auth.api'
import type { ManagedUser } from '@/platform/users/users.api'
import { envelope, errorResponse, metaEnvelope, stubApi, testUser } from '@/test/api'
import { queriesFor } from '@/test/render'

import { App } from './App'

const base: ManagedUser = {
  id: 2,
  username: 'alex',
  displayName: 'Alex Example',
  email: 'alex@example.test',
  role: 'USER',
  isActive: true,
  mustChangePassword: false,
  lockedUntil: null,
  requiresUnlock: false,
  lastLoginAt: null,
  createdAt: '2026-01-01T00:00:00Z',
}
const alex = base
const THREE_DAYS_AGO = new Date(Date.now() - 3 * 86_400_000).toISOString()
const bea: ManagedUser = { ...base, id: 3, username: 'bea', displayName: 'Bea Example', lastLoginAt: THREE_DAYS_AGO }
const self: ManagedUser = { ...base, id: 1, username: 'alice', displayName: 'Alice Doe', role: 'SUPER_ADMIN' }

const LIST = '/api/v1/admin/users'

function userPage(items: ManagedUser[], total = items.length) {
  return envelope({ items, page: 1, pageSize: 25, total, totalPages: total ? Math.ceil(total / 25) : 0 })
}

function renderUsers(routes: Parameters<typeof stubApi>[0], role: Role = 'SUPER_ADMIN', at = '/admin/users') {
  window.history.pushState({}, '', at)
  const fetchMock = stubApi({
    '/api/v1/meta': { body: metaEnvelope() },
    '/api/v1/auth/me': envelope(testUser({ role })),
    ...routes,
  })
  render(<App />)
  return fetchMock
}

const lastQuery = (fetchMock: ReturnType<typeof stubApi>) => Object.fromEntries(queriesFor(fetchMock, LIST).at(-1) ?? [])

afterEach(() => {
  document.cookie = 'test_csrf=; Max-Age=0; Path=/'
})

describe('user list filters and sorting', () => {
  it('reads filters and sort from the address and sends them to the API', async () => {
    const fetchMock = renderUsers(
      { [LIST]: userPage([alex]) },
      'SUPER_ADMIN',
      '/admin/users?role=ADMIN&status=locked&sort=lastLoginAt&order=desc&page=2&search=al',
    )

    await screen.findByRole('row', { name: /Alex Example/ })
    expect(lastQuery(fetchMock)).toEqual({
      search: 'al',
      role: 'ADMIN',
      status: 'locked',
      sort: 'lastLoginAt',
      order: 'desc',
      page: '2',
      pageSize: '25',
    })
    expect(screen.getByLabelText('Role', { selector: '#user-role-filter' })).toHaveValue('ADMIN')
    expect(screen.getByLabelText('Status')).toHaveValue('locked')
    expect(screen.getByRole('columnheader', { name: /Last signed in/ })).toHaveAttribute('aria-sort', 'descending')
  })

  it('writes filter changes to the address, starting again at page 1, and clears them', async () => {
    const fetchMock = renderUsers({ [LIST]: userPage([alex]) }, 'SUPER_ADMIN', '/admin/users?page=3')

    await screen.findByRole('row', { name: /Alex Example/ })
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'inactive')

    await waitFor(() => expect(window.location.search).toBe('?status=inactive'))
    await waitFor(() => expect(lastQuery(fetchMock)).toMatchObject({ status: 'inactive', page: '1' }))

    await userEvent.selectOptions(screen.getByLabelText('Role', { selector: '#user-role-filter' }), 'USER')
    await waitFor(() => expect(window.location.search).toBe('?role=USER&status=inactive'))

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(window.location.search).toBe(''))
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
    await waitFor(() => expect(lastQuery(fetchMock)).not.toHaveProperty('status'))
  })

  it('sorts on the server from the column headers', async () => {
    const fetchMock = renderUsers({ [LIST]: userPage([alex, bea]) })

    await screen.findByRole('row', { name: /Alex Example/ })
    expect(screen.getByRole('columnheader', { name: /Username/ })).toHaveAttribute('aria-sort', 'ascending')
    expect(lastQuery(fetchMock)).toMatchObject({ sort: 'username', order: 'asc' })

    await userEvent.click(screen.getByRole('button', { name: /Created/ }))
    await waitFor(() => expect(lastQuery(fetchMock)).toMatchObject({ sort: 'createdAt', order: 'asc' }))
    expect(window.location.search).toBe('?sort=createdAt')
    expect(screen.getByRole('columnheader', { name: /Created/ })).toHaveAttribute('aria-sort', 'ascending')
    expect(screen.getByRole('columnheader', { name: /Username/ })).not.toHaveAttribute('aria-sort')

    await userEvent.click(screen.getByRole('button', { name: /Created/ }))
    await waitFor(() => expect(lastQuery(fetchMock)).toMatchObject({ sort: 'createdAt', order: 'desc' }))
  })

  it('shows sign-in times and creation dates', async () => {
    renderUsers({ [LIST]: userPage([alex, bea]) })

    const neverRow = await screen.findByRole('row', { name: /Alex Example/ })
    expect(neverRow).toHaveTextContent('Never')
    const beaRow = screen.getByRole('row', { name: /Bea Example/ })
    expect(within(beaRow).getByText(/ago$/)).toHaveAttribute('dateTime', THREE_DAYS_AGO)
    expect(within(beaRow).getByText(/ago$/)).toHaveAttribute('title')
  })

  it('hides the role filter from administrators, who only manage users', async () => {
    const fetchMock = renderUsers({ [LIST]: userPage([alex]) }, 'ADMIN', '/admin/users?role=ADMIN')

    await screen.findByRole('row', { name: /Alex Example/ })
    expect(screen.queryByLabelText('Role')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toBeInTheDocument()
    expect(lastQuery(fetchMock)).not.toHaveProperty('role')
  })
})

describe('user selection', () => {
  it('selects all rows on the page, shows a mixed state and never selects your own row', async () => {
    renderUsers({ [LIST]: userPage([self, alex, bea]) })

    await screen.findByRole('row', { name: /Alex Example/ })
    const all = screen.getByRole('checkbox', { name: 'Select all users on this page' })
    const own = screen.getByRole('checkbox', { name: 'Select alice' })
    expect(own).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(own)
    expect(own).not.toBeChecked()
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Select alex' }))
    expect(all).toBePartiallyChecked()
    const bar = screen.getByRole('region', { name: 'Bulk actions' })
    expect(within(bar).getByText('1 selected')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Alex Example/ })).toHaveAttribute('data-selected', 'true')
    // Muted cell text is lifted on the selected row's accent tint (contrast; e2e a11y.spec.ts measures it).
    expect(screen.getByRole('row', { name: /Alex Example/ }).className).toContain('[&_.text-fg-muted]:text-fg')
    expect(screen.getByRole('row', { name: /alice/ })).not.toHaveAttribute('data-selected')
    await userEvent.click(all)
    expect(all).toBeChecked()
    expect(within(bar).getByText('2 selected')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Select bea' })).toBeChecked()
    expect(own).not.toBeChecked()

    await userEvent.click(within(bar).getByRole('button', { name: 'Clear selection' }))
    expect(all).not.toBeChecked()
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument()
  })

  it('confirms a bulk delete, sends the selected IDs and lists the failures', async () => {
    document.cookie = 'test_csrf=test-token; Path=/'
    let body: unknown
    let csrf: string | null = null
    renderUsers({
      [LIST]: userPage([self, alex, bea]),
      '/api/v1/admin/users/bulk': async (request) => {
        body = await request.json()
        csrf = request.headers.get('X-CSRF-Token')
        return envelope({
          results: [
            { userId: 2, ok: true, outcome: 'deleted', code: null, message: null },
            { userId: 3, ok: false, outcome: null, code: 'LAST_SUPER_ADMIN', message: 'The last super admin cannot be removed' },
          ],
          succeeded: 1,
          failed: 1,
        })
      },
    })

    await screen.findByRole('row', { name: /Alex Example/ })
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all users on this page' }))
    await userEvent.click(within(screen.getByRole('region', { name: 'Bulk actions' })).getByRole('button', { name: 'Delete' }))

    const confirm = await screen.findByRole('alertdialog')
    expect(confirm).toHaveAccessibleName('Delete 2 users?')
    expect(confirm).toHaveTextContent('Accounts that never signed in are removed.')
    expect(body).toBeUndefined()
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('1 removed, 1 failed.')).toBeInTheDocument()
    expect(body).toEqual({ action: 'delete', userIds: [2, 3] })
    expect(csrf).toBe('test-token')
    const failures = await screen.findByRole('dialog', { name: 'Some accounts were not changed' })
    expect(within(failures).getByText('bea')).toBeInTheDocument()
    expect(within(failures).getByText('The last super admin cannot be removed')).toBeInTheDocument()
    // The footer button, after the header's close icon.
    await userEvent.click(within(failures).getAllByRole('button', { name: 'Close' }).at(-1) as HTMLElement)

    // Only the account that failed stays selected.
    expect(screen.getByRole('checkbox', { name: 'Select bea' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Select alex' })).not.toBeChecked()
  })

  it('reports a bulk action that fully succeeded', async () => {
    let body: unknown
    renderUsers({
      [LIST]: userPage([alex, bea]),
      '/api/v1/admin/users/bulk': async (request) => {
        body = await request.json()
        return envelope({
          results: [
            { userId: 2, ok: true, outcome: 'deactivated', code: null, message: null },
            { userId: 3, ok: true, outcome: 'deactivated', code: null, message: null },
          ],
          succeeded: 2,
          failed: 0,
        })
      },
    })

    await screen.findByRole('row', { name: /Alex Example/ })
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all users on this page' }))
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }))

    expect(await screen.findByText('2 deactivated.')).toBeInTheDocument()
    expect(body).toEqual({ action: 'deactivate', userIds: [2, 3] })
    expect(screen.queryByRole('dialog', { name: 'Some accounts were not changed' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument()
  })
})

describe('deleting a user', () => {
  it.each([
    ['deleted', 'Deleted alex. The account never signed in, so it was removed.'],
    ['anonymised', 'Anonymised alex. It can no longer sign in; the audit log keeps what it did.'],
  ])('confirms, deletes and reports the %s outcome', async (outcome, message) => {
    let method: string | undefined
    renderUsers({
      [LIST]: userPage([alex]),
      '/api/v1/admin/users/2': (request) => {
        method = request.method
        return envelope({ outcome })
      },
    })

    await openUserAction('alex', 'Delete alex')
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm).toHaveAccessibleName('Delete alex?')
    expect(confirm).toHaveTextContent('Accounts with history are anonymised')
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete user' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(method).toBe('DELETE')
  })

  it('offers delete from the edit dialog and explains a refusal', async () => {
    renderUsers({
      [LIST]: userPage([alex]),
      '/api/v1/admin/users/2': errorResponse(409, 'LAST_SUPER_ADMIN'),
    })

    await openUserAction('alex', 'Edit alex')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete user' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete user' }))

    expect(await screen.findByText(/At least one active super admin must remain/)).toBeInTheDocument()
  })

  it('does not offer to delete your own account', async () => {
    renderUsers({ [LIST]: userPage([self]) })

    await userEvent.click(await screen.findByRole('button', { name: 'More actions for alice' }))
    const action = screen.getByRole('menuitem', { name: /Delete alice/ })
    expect(action).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(action)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})

describe('exporting users', () => {
  it('downloads with the current filters and sort after priming the session', async () => {
    const clicks: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.href)
    })
    const fetchMock = renderUsers({ [LIST]: userPage([alex]) }, 'SUPER_ADMIN', '/admin/users?status=active&role=USER&sort=createdAt&order=desc&search=al')

    await screen.findByRole('row', { name: /Alex Example/ })
    const meCalls = fetchMock.mock.calls.filter(([request]) => new URL(request.url).pathname === '/api/v1/auth/me').length
    await userEvent.click(screen.getByRole('button', { name: /Export/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Excel (.xlsx)' }))

    await waitFor(() => expect(clicks).toHaveLength(1))
    const url = new URL(clicks[0] ?? '')
    expect(url.pathname).toBe('/api/v1/admin/users/export')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      format: 'xlsx',
      search: 'al',
      role: 'USER',
      status: 'active',
      sort: 'createdAt',
      order: 'desc',
    })
    expect(fetchMock.mock.calls.filter(([request]) => new URL(request.url).pathname === '/api/v1/auth/me').length).toBeGreaterThan(meCalls)
  })

  it('refuses to export more than 10,000 accounts', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    renderUsers({ [LIST]: userPage([alex], 10001) })

    await screen.findByRole('row', { name: /Alex Example/ })
    await userEvent.click(screen.getByRole('button', { name: /Export/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'CSV' }))

    expect(await screen.findByText('More than 10,000 accounts match. Narrow the filters, then export again.')).toBeInTheDocument()
    expect(click).not.toHaveBeenCalled()
  })
})
