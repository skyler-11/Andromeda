import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Role } from '@/platform/auth/auth.api'
import type { ManagedUser } from '@/platform/users/users.api'
import { envelope, metaEnvelope, stubApi, testUser } from '@/test/api'

import { App } from './App'

const alex: ManagedUser = {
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

const page = (items: ManagedUser[]) => envelope({ items, page: 1, pageSize: 25, total: items.length, totalPages: 1 })

function renderUsers(routes: Parameters<typeof stubApi>[0] = {}, role: Role = 'SUPER_ADMIN') {
  window.history.pushState({}, '', '/admin/users')
  stubApi({
    '/api/v1/meta': { body: metaEnvelope() },
    '/api/v1/auth/me': envelope(testUser({ role })),
    '/api/v1/admin/users': page([alex]),
    ...routes,
  })
  render(<App />)
}

/** jsdom has no layout: give every element the widths the table frame would have. */
function layout({ frame, content }: { frame: number; content: number }) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(frame)
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(content)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('user dialogs', () => {
  it('edits in a centered dialog that traps focus and returns it to the row action', async () => {
    renderUsers()
    const edit = await screen.findByRole('button', { name: 'Edit alex' })
    await userEvent.click(edit)

    const dialog = await screen.findByRole('dialog', { name: 'Edit alex' })
    expect(dialog).toHaveAccessibleDescription('The username cannot be changed.')
    const name = within(dialog).getByLabelText('Display name')
    await waitFor(() => expect(name).toHaveFocus())
    expect(name).toHaveValue('Alex Example')

    // Footer: Cancel, then the primary action last (on the right).
    const buttons = within(dialog).getAllByRole('button')
    expect(buttons.slice(-2).map((button) => button.textContent)).toEqual(['Cancel', 'Save changes'])

    // Focus stays inside: backwards from the first field reaches the close button, then wraps to the end.
    await userEvent.tab({ shift: true })
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(within(dialog).getByRole('button', { name: 'Save changes' })).toHaveFocus()
    await userEvent.tab()
    expect(dialog).toContainElement(document.activeElement as HTMLElement)

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit alex' })).toHaveFocus())
  })

  it('adds a user in a dialog with help under the fields and readable role names', async () => {
    renderUsers()
    await userEvent.click(await screen.findByRole('button', { name: 'Add user' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add user' })

    expect(within(dialog).getByLabelText('Username')).toHaveAccessibleDescription('Used to sign in. It cannot be changed later.')
    const role = within(dialog).getByLabelText('Role')
    expect(within(role).getAllByRole('option').map((option) => [option.getAttribute('value'), option.textContent])).toEqual([
      ['USER', 'User'],
      ['ADMIN', 'Admin'],
      ['SUPER_ADMIN', 'Super admin'],
    ])
    expect(within(dialog).getAllByRole('button').at(-1)).toHaveTextContent('Create user')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add user' })).toHaveFocus())
  })

  it('starts each opening with a fresh form', async () => {
    renderUsers()
    await userEvent.click(await screen.findByRole('button', { name: 'Add user' }))
    await userEvent.type(within(await screen.findByRole('dialog')).getByLabelText('Username'), 'draft')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Add user' }))
    expect(within(await screen.findByRole('dialog')).getByLabelText('Username')).toHaveValue('')
  })

  it('resets a password in a dialog and returns focus to the row action', async () => {
    renderUsers({ '/api/v1/admin/users/2/reset-password': envelope({ ...alex, mustChangePassword: true }) })
    const reset = await screen.findByRole('button', { name: 'Reset password for alex' })
    await userEvent.click(reset)
    const dialog = await screen.findByRole('dialog', { name: 'Reset password for alex' })
    const password = within(dialog).getByLabelText('Temporary password')
    await waitFor(() => expect(password).toHaveFocus())

    await userEvent.type(password, 'new temporary password')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reset password' }))
    expect(await screen.findByText('Password reset for alex.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reset password for alex' })).toHaveFocus())
  })
})

describe('users table', () => {
  it('shows roles as readable pills and keeps the API value on the element', async () => {
    renderUsers({ '/api/v1/admin/users': page([{ ...alex, role: 'SUPER_ADMIN' }]) })
    const row = await screen.findByRole('row', { name: /Alex Example/ })
    const pill = within(row).getByText('Super admin')
    expect(pill).toHaveAttribute('data-role', 'SUPER_ADMIN')
    expect(row).not.toHaveTextContent('SUPER_ADMIN')
  })

  it('renders action tooltips in a portal, outside the table frame that would clip them', async () => {
    renderUsers()
    const reset = await screen.findByRole('button', { name: 'Reset password for alex' })
    await userEvent.hover(reset)
    const tooltip = await screen.findByText('Reset password for alex')
    expect(tooltip.parentElement).toBe(document.body)
    expect(screen.getByRole('table', { name: 'Users' })).not.toContainElement(tooltip)
  })

  it('folds row actions into a "More" menu when the table is wider than its frame', async () => {
    layout({ frame: 1000, content: 1400 })
    renderUsers()
    const row = await screen.findByRole('row', { name: /Alex Example/ })
    expect(within(row).queryByRole('button', { name: 'Edit alex' })).not.toBeInTheDocument()

    await userEvent.click(within(row).getByRole('button', { name: 'More actions for alex' }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Edit alex',
      'Unlock alexalex is not locked; there is nothing to unlock.',
      'Sessions for alex',
      'Reset password for alex',
      'Delete alex',
    ])
    expect(within(menu).getByRole('menuitem', { name: /Unlock alex/ })).toHaveAttribute('aria-disabled', 'true')

    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Reset password for alex' }))
    expect(await screen.findByRole('dialog', { name: 'Reset password for alex' })).toBeInTheDocument()
  })

  it('always uses the menu on narrow screens', async () => {
    layout({ frame: 360, content: 360 })
    renderUsers()
    const row = await screen.findByRole('row', { name: /Alex Example/ })
    expect(within(row).getByRole('button', { name: 'More actions for alex' })).toBeInTheDocument()
  })

  it('keeps the actions as icon buttons when everything fits', async () => {
    layout({ frame: 1200, content: 1200 })
    renderUsers()
    const row = await screen.findByRole('row', { name: /Alex Example/ })
    expect(within(row).getByRole('button', { name: 'Edit alex' })).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: 'More actions for alex' })).not.toBeInTheDocument()
  })
})
