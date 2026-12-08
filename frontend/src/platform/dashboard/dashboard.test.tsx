import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PLATFORM_NAV } from '@/platform/layout/nav'
import type { NavItem } from '@/platform/registry/registry'
import { envelope, errorResponse, stubApi } from '@/test/api'
import { renderPage } from '@/test/render'

import type { DashboardCard } from './dashboard.api'
import { PLATFORM_DASHBOARD_ICONS } from './dashboard.icons'
import { DashboardPage } from './Dashboard.view'

const CARDS: DashboardCard[] = [
  { key: 'accounts', label: 'Accounts', value: 1234, tone: 'info', description: '1,200 active', href: '/admin/users' },
  { key: 'active_sessions', label: 'Active sessions', value: 3, tone: 'success', description: null, href: null },
]

const NAV: NavItem[] = [
  ...PLATFORM_NAV,
  { label: 'Reports', path: '/reports', description: 'Monthly figures.' },
  { label: 'Settings', path: '/admin/settings', section: 'admin', minRole: 'SUPER_ADMIN' },
]

function renderDashboard(user: Record<string, unknown> = {}) {
  return renderPage(<DashboardPage appName="Test App" modules={[]} nav={NAV} icons={PLATFORM_DASHBOARD_ICONS} />, user)
}

afterEach(() => {
  vi.useRealTimers()
})

describe('dashboard', () => {
  it('renders stat cards from the API, linking those with an href', async () => {
    stubApi({ '/api/v1/dashboard': envelope({ cards: CARDS }) })
    renderDashboard()

    const accounts = await screen.findByRole('link', { name: /^Accounts/ })
    expect(accounts).toHaveAttribute('href', '/admin/users')
    // The exact value is announced once even while the visible number counts up.
    expect(within(accounts).getByText((1234).toLocaleString(), { selector: '.sr-only' })).toBeInTheDocument()
    expect(accounts).toHaveTextContent('1,200 active')

    const sessions = screen.getByText('Active sessions')
    expect(sessions.closest('a')).toBeNull()
  })

  it('shows a friendly panel when there are no cards for this user', async () => {
    stubApi({ '/api/v1/dashboard': envelope({ cards: [] }) })
    renderDashboard({ role: 'USER' })

    expect(await screen.findByText("You're all set")).toBeInTheDocument()
    const quickLinks = screen.getByRole('heading', { name: 'Quick links' }).closest('section') as HTMLElement
    expect(within(quickLinks).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/reports'])
  })

  it('reports a load failure and retries', async () => {
    let attempts = 0
    stubApi({
      '/api/v1/dashboard': () =>
        ++attempts === 1 ? errorResponse(503, 'NOT_READY', 'Service is not ready') : envelope({ cards: CARDS }),
    })
    renderDashboard()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The overview could not be loaded.')
    expect(alert).toHaveTextContent('Service is not ready')
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: /^Accounts/ })).toBeInTheDocument()
  })

  it('offers quick links to the pages this role may open, except Home', async () => {
    stubApi({ '/api/v1/dashboard': envelope({ cards: [] }) })
    renderDashboard({ role: 'ADMIN' })

    const quickLinks = (await screen.findByRole('heading', { name: 'Quick links' })).closest('section') as HTMLElement
    const links = within(quickLinks).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/reports', '/admin/users'])
    expect(links[0]).toHaveTextContent('Monthly figures.')
    expect(within(quickLinks).queryByRole('link', { name: /Settings/ })).not.toBeInTheDocument()
  })

  it.each([
    [9, 'morning'],
    [14, 'afternoon'],
    [21, 'evening'],
    [3, 'evening'],
  ])('greets the user by the local time of day (%i:00 is %s)', async (hour, part) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 2, 2, hour, 30))
    stubApi({ '/api/v1/dashboard': envelope({ cards: [] }) })
    renderDashboard()

    expect(await screen.findByRole('heading', { level: 1, name: `Good ${part}, Alice Doe` })).toBeInTheDocument()
    expect(screen.getByText('Test App')).toBeInTheDocument()
  })
})
