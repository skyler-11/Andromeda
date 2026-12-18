import { ClipboardDocumentListIcon } from '@heroicons/react/24/outline'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import type { CurrentUser, Role } from '@/platform/auth/auth.api'
import { AuthContext, type Auth } from '@/platform/auth/auth.hook'
import type { NavItem } from '@/platform/registry/registry'
import { UiProvider } from '@/platform/ui'
import { testUser } from '@/test/api'

import { AppShell } from './AppShell.view'
import { setDocumentAppName } from './documentTitle.hook'
import { SECTIONS_STORAGE_KEY, SIDEBAR_STORAGE_KEY } from './layout.hook'
import { navItemFor, PLATFORM_NAV } from './nav'

const NAV: NavItem[] = [
  ...PLATFORM_NAV,
  { label: 'Reports', path: '/reports' },
  { label: 'Audit log', path: '/admin/audit', icon: ClipboardDocumentListIcon, section: 'admin', minRole: 'ADMIN' },
  { label: 'System settings', path: '/admin/settings', section: 'admin', minRole: 'SUPER_ADMIN', accent: 'warning' },
]

function renderShell(role: Role = 'USER', path = '/') {
  const auth: Auth = {
    state: { status: 'signedIn', user: testUser({ role }) as CurrentUser },
    signIn: vi.fn(),
    signOut: vi.fn(),
    changePassword: vi.fn(),
    refreshUser: vi.fn(),
    replaceUser: vi.fn(),
  }
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <AppShell appName="Test App" nav={NAV} version="1.2.3" />,
        children: [
          { index: true, element: <h1>Home page</h1> },
          { path: 'reports', element: <h1>Reports page</h1> },
          { path: 'admin/audit', element: <h1>Audit page</h1> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  return render(
    <UiProvider>
      <AuthContext value={auth}>
        <RouterProvider router={router} />
      </AuthContext>
    </UiProvider>,
  )
}

function expectSidebarLinks(names: string[]) {
  const links = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link')
  expect(links).toHaveLength(names.length)
  names.forEach((name, index) => expect(links[index]).toHaveAccessibleName(name))
}

describe('tab title', () => {
  it('titles each page after its nav entry by default', () => {
    setDocumentAppName('Test App')
    renderShell('SUPER_ADMIN', '/admin/audit')
    expect(document.title).toBe('Audit log · Test App')
  })

  it('finds the nav entry of a path, its sub-pages included, and never matches Home by prefix', () => {
    expect(navItemFor(NAV, '/')?.label).toBe('Home')
    expect(navItemFor(NAV, '/reports/42')?.label).toBe('Reports')
    expect(navItemFor(NAV, '/admin/users/')?.label).toBe('Control Center')
    expect(navItemFor(NAV, '/account/password')).toBeUndefined()
  })
})

describe('sidebar', () => {
  it('tints main tiles with the accent and Administration with its companion, lets an entry override it, and fills the active tile with the accent', () => {
    renderShell('SUPER_ADMIN')
    const tintOf = (name: string) =>
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name }).closest('li')?.getAttribute('data-accent')
    expect(['Home', 'Reports', 'Control Center', 'Audit log', 'System settings'].map(tintOf)).toEqual([
      'primary',
      'primary',
      'companion',
      'companion',
      'warning',
    ])
    const home = within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Home' })
    expect(home).toHaveAttribute('aria-current', 'page')
    expect(home.querySelector('[aria-hidden="true"]')?.className).toContain('bg-(--app-tint-primary-solid)')
    const reports = within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Reports' })
    expect(reports.querySelector('[aria-hidden="true"]')?.className).toContain('bg-(--tint-tile)')
  })

  it('fills an active Administration tile with the accent, not the companion', () => {
    renderShell('SUPER_ADMIN', '/admin/audit')
    const audit = within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Audit log' })
    expect(audit).toHaveAttribute('aria-current', 'page')
    expect(audit.closest('li')).toHaveClass('tint-companion')
    const tile = audit.querySelector('[aria-hidden="true"]')?.className ?? ''
    expect(tile).toContain('bg-(--app-tint-primary-solid)')
    expect(tile).not.toContain('--tint-tile')
    expect(audit).toHaveClass('text-accent')
  })

  it.each<[Role, string[]]>([
    ['USER', ['Home', 'Reports']],
    ['ADMIN', ['Home', 'Reports', 'Control Center', 'Audit log']],
    ['SUPER_ADMIN', ['Home', 'Reports', 'Control Center', 'Audit log', 'System settings']],
  ])('shows %s only the entries their role allows, grouped by section', (role, expected) => {
    renderShell(role)
    expectSidebarLinks(expected)
    const admin = screen.queryByRole('list', { name: 'Administration' })
    if (role === 'USER') expect(admin).not.toBeInTheDocument()
    else expect(within(admin as HTMLElement).getByRole('link', { name: 'Control Center' })).toHaveAttribute('href', '/admin')
  })

  it('marks the current page and keeps Home exact', async () => {
    renderShell()
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    await userEvent.click(screen.getByRole('link', { name: 'Reports' }))
    expect(await screen.findByRole('heading', { name: 'Reports page' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('collapses to icons, keeps link names and remembers the choice', async () => {
    const { unmount } = renderShell('ADMIN')
    await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('true')
    expect(screen.getByRole('link', { name: 'Audit log' })).toHaveAttribute('title', 'Audit log')
    unmount()

    renderShell('ADMIN')
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    expectSidebarLinks(['Home', 'Reports', 'Control Center', 'Audit log'])
    await userEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('false')
  })

  it('opens the mobile drawer, closes it with Escape and after navigating', async () => {
    renderShell()
    const menuButton = screen.getByRole('button', { name: 'Open navigation' })
    expect(menuButton).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(menuButton)
    const drawer = await screen.findByRole('dialog', { name: 'Test App' })
    expect(within(drawer).getByRole('link', { name: 'Reports' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    // The drawer slides out, then leaves.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('link', { name: 'Reports' }))
    expect(await screen.findByRole('heading', { name: 'Reports page' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('offers a skip link to the main content', () => {
    renderShell()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
  })
  it('marks only the active entry with the accent, in any section', async () => {
    renderShell('SUPER_ADMIN')
    const accented = () =>
      within(screen.getByRole('navigation', { name: 'Main' }))
        .getAllByRole('link')
        .filter((link) => link.className.includes('bg-accent-quiet'))
        .map((link) => link.getAttribute('href'))
    expect(accented()).toEqual(['/'])
    await userEvent.click(screen.getByRole('link', { name: 'Reports' }))
    expect(await screen.findByRole('heading', { name: 'Reports page' })).toBeInTheDocument()
    expect(accented()).toEqual(['/reports'])
  })

  it('folds a section away, remembers it, and unfolds it again', async () => {
    const { unmount } = renderShell('ADMIN')
    const header = screen.getByRole('button', { name: 'Administration' })
    expect(header).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(header)
    expect(header).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: 'Control Center' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument()
    expect(window.localStorage.getItem(SECTIONS_STORAGE_KEY)).toBe('["admin"]')
    unmount()

    renderShell('ADMIN')
    expect(screen.queryByRole('link', { name: 'Control Center' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Administration' }))
    expect(screen.getByRole('link', { name: 'Control Center' })).toBeInTheDocument()
  })

  it('shows the app version in the sidebar footer', () => {
    renderShell()
    expect(screen.getByText('Version 1.2.3')).toBeInTheDocument()
  })

  it('keeps the sidebar at the window\u2019s full height below the top bar, with its own scroll and a pinned footer', () => {
    renderShell('ADMIN')
    const sidebar = screen.getByRole('complementary')
    // Sticky in the page's flow (not fixed beside it), 56px from the top, the window's height minus the bar.
    for (const name of ['sticky', 'top-14', 'h-[calc(100dvh-3.5rem)]', 'flex', 'flex-col']) expect(sidebar.className.split(' ')).toContain(name)
    expect(sidebar.className).not.toMatch(/(^|\s)fixed(\s|$)/)
    // Its column carries the surface and hairline, and stretches with the page (no fixed height).
    const column = sidebar.parentElement as HTMLElement
    expect(column.className.split(' ')).toEqual(expect.arrayContaining(['bg-surface', 'border-r', 'shrink-0', 'lg:block']))
    expect(column.className).not.toMatch(/(^|\s)(h-|self-start|sticky|fixed)/)
    expect(column.parentElement?.className.split(' ')).toContain('lg:flex')
    // The list scrolls by itself; the footer (version, collapse) stays at the bottom.
    const nav = within(sidebar).getByRole('navigation', { name: 'Main' })
    expect(nav.className.split(' ')).toEqual(expect.arrayContaining(['flex-1', 'overflow-y-auto']))
    const footer = within(sidebar).getByRole('button', { name: 'Collapse sidebar' }).closest('div.border-t') as HTMLElement
    expect(footer.className.split(' ')).toContain('shrink-0')
    expect(footer).toHaveTextContent('Version 1.2.3')
    expect(sidebar.lastElementChild).toBe(footer)
  })
})
