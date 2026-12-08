import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { HELP_PAGES } from '@/help/pages'
import { UiProvider } from '@/platform/ui'

import { HelpCenter } from './Help.view'
import { plainText, searchHelp, searchTerms, visibleHelpPages, type HelpPage } from './help.search'

const PAGES: HelpPage[] = [
  { slug: 'passwords', title: 'Passwords', summary: 'Change it.', body: 'Open **Change password**. A locked account needs an administrator.' },
  { slug: 'devices', title: 'Signed-in devices', summary: 'Sessions.', body: 'Sign out other devices from [the list](/account/sessions).' },
  { slug: 'users', title: 'Managing users', summary: 'Admin.', body: 'Unlock a locked user with the unlock button.', minRole: 'ADMIN' },
  { slug: 'mail', title: 'Email', summary: 'Outbox.', body: 'Retry failed mail.', minRole: 'ADMIN', module: 'email' },
]

function renderHelp(path: string, pages: readonly HelpPage[] = PAGES) {
  const router = createMemoryRouter(
    [
      { path: '/help', element: <HelpCenter pages={pages} /> },
      { path: '/help/:slug', element: <HelpCenter pages={pages} /> },
    ],
    { initialEntries: [path] },
  )
  render(
    <UiProvider>
      <RouterProvider router={router} />
    </UiProvider>,
  )
  return router
}

describe('help search', () => {
  it('reduces Markdown to searchable text', () => {
    expect(plainText('## Title\n\n- **Bold** and `code` with [a link](/x)')).toBe('Title Bold and code with a link')
  })

  it('finds pages containing every word, title hits first', () => {
    expect(searchTerms('  Locked   ACCOUNT locked ')).toEqual(['locked', 'account'])
    // Equal scores fall back to title order.
    expect(searchHelp(PAGES, 'locked').map((hit) => hit.page.slug)).toEqual(['users', 'passwords'])
    expect(searchHelp(PAGES, 'locked administrator').map((hit) => hit.page.slug)).toEqual(['passwords'])
    expect(searchHelp(PAGES, 'devices')[0]?.page.slug).toBe('devices')
    expect(searchHelp(PAGES, '')).toEqual([])
    expect(searchHelp(PAGES, 'nothing-like-this')).toEqual([])
  })

  it('treats regular-expression characters in a query as text', () => {
    expect(() => searchHelp(PAGES, '(*+?[')).not.toThrow()
  })

  it('hides administrator topics from users and topics of disabled modules', () => {
    expect(visibleHelpPages(PAGES, 'USER', ['email']).map((page) => page.slug)).toEqual(['passwords', 'devices'])
    expect(visibleHelpPages(PAGES, 'ADMIN', []).map((page) => page.slug)).toEqual(['passwords', 'devices', 'users'])
    expect(visibleHelpPages(PAGES, 'SUPER_ADMIN', ['email']).map((page) => page.slug)).toHaveLength(4)
  })

  it("loads every page of the app's help with a title and text", () => {
    expect(HELP_PAGES.length).toBeGreaterThanOrEqual(9)
    for (const page of HELP_PAGES) {
      expect(page.title, page.slug).toMatch(/\w/)
      expect(page.body.length, page.slug).toBeGreaterThan(200)
      expect(page.body.startsWith('# '), page.slug).toBe(false)
    }
  })
})

describe('help centre', () => {
  it('lists topics by audience and searches as you type, with highlighted matches', async () => {
    renderHelp('/help')
    expect(screen.getByRole('heading', { name: 'Using the app' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Administration' })).toBeInTheDocument()

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search help' }), 'unlock')
    expect(await screen.findByText('1 page matches “unlock”.')).toHaveAttribute('role', 'status')
    const results = screen.getByRole('list', { name: 'Search help' })
    const link = within(results).getByRole('link', { name: /Managing users/ })
    expect(link).toHaveAttribute('href', '/help/users?q=unlock')
    expect(within(link).getAllByText(/unlock/i, { selector: 'mark' }).length).toBeGreaterThan(0)
  })

  it('moves between the search box and results with the arrow keys, and / jumps to search', async () => {
    renderHelp('/help?q=locked')
    const search = screen.getByRole('searchbox', { name: 'Search help' })
    const links = within(screen.getByRole('list', { name: 'Search help' })).getAllByRole('link')
    expect(links).toHaveLength(2)

    search.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(links[0]).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(links[1]).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(search).toHaveFocus()

    links[0]?.focus()
    fireEvent.keyDown(links[0] as HTMLElement, { key: '/' })
    expect(search).toHaveFocus()
  })

  it('says when nothing matches', async () => {
    renderHelp('/help?q=zebra')
    expect(screen.getByRole('status')).toHaveTextContent('No pages match “zebra”.')
    expect(screen.getByText('Nothing found')).toBeInTheDocument()
  })

  it('opens a page with the search words marked and in-app links kept in the app', async () => {
    const router = renderHelp('/help/passwords?q=locked')
    expect(screen.getByRole('heading', { level: 1, name: 'Passwords' })).toBeInTheDocument()
    expect(screen.getByText('locked', { selector: 'mark' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to results' })).toHaveAttribute('href', '/help?q=locked')

    await userEvent.click(screen.getByRole('link', { name: 'Back to results' }))
    expect(router.state.location.search).toBe('?q=locked')
  })

  it('renders links from Markdown safely', () => {
    renderHelp('/help/devices')
    expect(screen.getByRole('link', { name: 'the list' })).toHaveAttribute('href', '/account/sessions')
  })

  it('does not show a page the user may not see', () => {
    renderHelp('/help/users', visibleHelpPages(PAGES, 'USER', []))
    expect(screen.getByText('Help page not found')).toBeInTheDocument()
    expect(screen.queryByText(/unlock button/)).not.toBeInTheDocument()
  })
})
