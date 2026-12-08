import { ClipboardDocumentListIcon } from '@heroicons/react/24/outline'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import type { CurrentUser, Role } from '@/platform/auth/auth.api'
import { AuthContext, type Auth } from '@/platform/auth/auth.hook'
import type { NavItem } from '@/platform/registry/registry'
import { UiProvider } from '@/platform/ui'
import { testUser } from '@/test/api'

import { AppShell } from './AppShell.view'
import { SECTIONS_STORAGE_KEY, SIDEBAR_STORAGE_KEY } from './layout.hook'
import { PLATFORM_NAV } from './nav'

const NAV: NavItem[] = [
  ...PLATFORM_NAV,
  { label: 'Reports', path: '/reports' },
  { label: 'Audit log', path: '/admin/audit', icon: ClipboardDocumentListIcon, section: 'admin', minRole: 'ADMIN' },
  { label: 'System settings', path: '/admin/settings', section: 'admin', minRole: 'SUPER_ADMIN', accent: 'warning' },
]

function renderShell(role: Role = 'USER') {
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
        ],
      },
    ],
    { initialEntries: ['/'] },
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

describe('sidebar', () => {
  it.each<[Role, string[]]>([
    ['USER', ['Home', 'Reports']],
    ['ADMIN', ['Home', 'Reports', 'Users', 'Audit log']],
    ['SUPER_ADMIN', ['Home', 'Reports', 'Users', 'System health', 'Audit log', 'System settings']],
  ])('shows %s only the entries their role allows, grouped by section', (role, expected) => {
    renderShell(role)
    expectSidebarLinks(expected)
    const admin = screen.queryByRole('list', { name: 'Administration' })
    if (role === 'USER') expect(admin).not.toBeInTheDocument()
    else expect(within(admin as HTMLElement).getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/admin/users')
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
    expectSidebarLinks(['Home', 'Reports', 'Users', 'Audit log'])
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
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('link', { name: 'Reports' }))
    expect(await screen.findByRole('heading', { name: 'Reports page' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('offers a skip link to the main content', () => {
    renderShell()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
  })
  it('gives each section its accent, which an entry may override', () => {
    renderShell('SUPER_ADMIN')
    const accent = (name: string) => screen.getByRole('link', { name }).closest('li')?.getAttribute('data-accent')
    expect(accent('Home')).toBe('primary')
    expect(accent('Users')).toBe('secondary')
    expect(accent('System settings')).toBe('warning')
  })

  it('folds a section away, remembers it, and unfolds it again', async () => {
    const { unmount } = renderShell('ADMIN')
    const header = screen.getByRole('button', { name: 'Administration' })
    expect(header).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(header)
    expect(header).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument()
    expect(window.localStorage.getItem(SECTIONS_STORAGE_KEY)).toBe('["admin"]')
    unmount()

    renderShell('ADMIN')
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Administration' }))
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument()
  })

  it('shows the app version in the sidebar footer', () => {
    renderShell()
    expect(screen.getByText('Version 1.2.3')).toBeInTheDocument()
  })
})
