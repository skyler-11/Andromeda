import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'

import { UiProvider } from '@/platform/ui'

import { WHATS_NEW_STORAGE_KEY } from './whatsnew.hook'
import { WhatsNewPage } from './WhatsNew.view'

const FIXTURE = readFileSync(resolve('src/test/fixtures/CHANGELOG.fixture.md'), 'utf8')

function renderNotes(at: string, changelog = FIXTURE, version = '1.3.0') {
  const page = <WhatsNewPage changelog={changelog} version={version} />
  const router = createMemoryRouter(
    [
      { path: '/whats-new', element: page },
      { path: '/whats-new/:version', element: page },
    ],
    { initialEntries: [at] },
  )
  render(
    <UiProvider>
      <RouterProvider router={router} />
    </UiProvider>,
  )
  return router
}

const rail = () => screen.getByRole('navigation', { name: 'Releases' })
const railLinks = () => within(rail()).getAllByRole('link').map((link) => link.getAttribute('href'))
const panelTitle = (name: string) => screen.findByRole('heading', { level: 2, name })

describe("what's new timeline", () => {
  it('opens the newest release at its own address', async () => {
    const router = renderNotes('/whats-new')
    expect(await panelTitle('Version 1.3.0')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/whats-new/1.3.0')
    expect(screen.getByRole('heading', { level: 1, name: "What's new" })).toBeInTheDocument()
    expect(within(rail()).getByRole('link', { current: 'page' })).toHaveAttribute('href', '/whats-new/1.3.0')
  })

  it('groups the rail by year and month, newest first, with the kinds of change of each release', async () => {
    renderNotes('/whats-new/1.3.0')
    await panelTitle('Version 1.3.0')
    const years = within(rail()).getAllByRole('region')
    expect(years.map((year) => year.getAttribute('aria-label'))).toEqual(['Coming next', '2027', '2026'])
    expect(within(years[1] as HTMLElement).getAllByRole('heading', { level: 4 }).map((month) => month.textContent)).toEqual(['February', 'January'])
    expect(within(years[2] as HTMLElement).getAllByRole('heading', { level: 4 }).map((month) => month.textContent)).toEqual(['November', 'September'])
    expect(railLinks()).toEqual(['/whats-new/unreleased', '/whats-new/1.3.0', '/whats-new/1.2.1', '/whats-new/1.2.0', '/whats-new/1.0.0'])
    const latest = within(rail()).getByRole('link', { current: 'page' })
    expect(latest).toHaveTextContent('Added, Changed, Security')
    expect(latest).toHaveTextContent('February 14, 2027')
  })

  it('shows the release in sections with badges, entries on a timeline, and folds long entries', async () => {
    renderNotes('/whats-new/1.2.1')
    expect(await panelTitle('Version 1.2.1')).toBeInTheDocument()
    expect(screen.getByText(/Released/)).toHaveTextContent('Released January 20, 2027')
    const fixed = screen.getByRole('list', { name: 'Fixed: changes' })
    expect(within(fixed).getAllByRole('listitem')).toHaveLength(2)
    const more = within(fixed).getByRole('button', { name: 'Show more' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById(more.getAttribute('aria-controls') ?? '')).toHaveClass('line-clamp-3')
    await userEvent.click(more)
    expect(within(fixed).getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById(more.getAttribute('aria-controls') ?? '')).not.toHaveClass('line-clamp-3')
  })

  it('pages to older and newer releases, and opens the unreleased section by its address', async () => {
    const router = renderNotes('/whats-new/1.2.1')
    await panelTitle('Version 1.2.1')
    expect(screen.getByRole('link', { name: 'Newer release 1.3.0' })).toHaveAttribute('href', '/whats-new/1.3.0')
    await userEvent.click(screen.getByRole('link', { name: 'Older release 1.2.0' }))
    expect(await panelTitle('Version 1.2.0')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/whats-new/1.2.0')

    await userEvent.click(within(rail()).getByRole('link', { name: /^Unreleased/ }))
    expect(await panelTitle('Unreleased')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Newer release/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Older release 1.3.0' })).toBeInTheDocument()
  })

  it('says when a release does not exist and links to the latest', async () => {
    renderNotes('/whats-new/9.9.9')
    expect(await screen.findByText('Release not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Show the latest release' })).toHaveAttribute('href', '/whats-new/1.3.0')
  })

  it('searches releases by version, date or words', async () => {
    renderNotes('/whats-new/1.3.0')
    await panelTitle('Version 1.3.0')
    const search = within(rail()).getByRole('searchbox', { name: 'Search releases' })
    await userEvent.type(search, 'time zone')
    expect(await within(rail()).findByText('1 release matches.')).toBeInTheDocument()
    expect(railLinks()).toEqual(['/whats-new/1.2.1'])

    await userEvent.clear(search)
    await userEvent.type(search, 'November')
    await waitFor(() => expect(railLinks()).toEqual(['/whats-new/1.2.0']))
    expect(within(rail()).getByText('1 release matches.')).toBeInTheDocument()

    await userEvent.clear(search)
    await userEvent.type(search, 'nothing like this')
    expect(await within(rail()).findByText('No releases match. Try other words.')).toBeInTheDocument()
    // The open release stays on screen while searching.
    expect(screen.getByRole('heading', { level: 2, name: 'Version 1.3.0' })).toBeInTheDocument()
  })

  it('marks the releases since the last visit as new, then remembers this version', async () => {
    window.localStorage.setItem(WHATS_NEW_STORAGE_KEY, '1.2.0')
    renderNotes('/whats-new/1.3.0')
    await panelTitle('Version 1.3.0')
    expect(screen.getByText('New since your last visit')).toBeInTheDocument()
    const fresh = within(rail())
      .getAllByRole('link')
      .filter((link) => within(link).queryByText('New'))
      .map((link) => link.getAttribute('href'))
    expect(fresh).toEqual(['/whats-new/1.3.0', '/whats-new/1.2.1'])
    expect(window.localStorage.getItem(WHATS_NEW_STORAGE_KEY)).toBe('1.3.0')

    // The marks last for the whole visit, not only the first render.
    await userEvent.click(within(rail()).getByRole('link', { name: /^1\.2\.0/ }))
    await panelTitle('Version 1.2.0')
    expect(screen.queryByText('New since your last visit')).not.toBeInTheDocument()
    await userEvent.click(within(rail()).getByRole('link', { name: /^1\.2\.1/ }))
    await panelTitle('Version 1.2.1')
    expect(screen.getByText('New since your last visit')).toBeInTheDocument()
  })

  it('marks only the newest release on a first visit', async () => {
    renderNotes('/whats-new/1.2.1')
    await panelTitle('Version 1.2.1')
    expect(screen.queryByText('New since your last visit')).not.toBeInTheDocument()
    expect(within(within(rail()).getByRole('link', { name: /^1\.3\.0/ })).getByText('New')).toBeInTheDocument()
  })

  it('folds the rail into a disclosure that closes after choosing a release', async () => {
    renderNotes('/whats-new/1.3.0')
    await panelTitle('Version 1.3.0')
    const toggle = within(rail()).getByRole('button', { name: /All releases \(5\)/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    expect(panel).toHaveClass('max-lg:hidden')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(panel).not.toHaveClass('max-lg:hidden')
    await userEvent.click(within(rail()).getByRole('link', { name: /^1\.0\.0/ }))
    await panelTitle('Version 1.0.0')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('keeps a friendly empty state while the changelog has no releases', async () => {
    renderNotes('/whats-new', '# Changelog\n\n## [Unreleased]\n', '0.1.0')
    expect(await screen.findByText('No release notes yet')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Releases' })).not.toBeInTheDocument()
  })

  it('renders entries as Markdown without raw HTML or script links', async () => {
    renderNotes('/whats-new/1.0.0', '## [1.0.0] - 2026-01-01\n\n- Safe <img src=x onerror="alert(1)"> [bad](javascript:alert(1)) **bold**\n')
    await panelTitle('Version 1.0.0')
    expect(document.querySelector('img')).toBeNull()
    expect(screen.queryByRole('link', { name: 'bad' })).toBeNull()
    expect(screen.getByText('bold').tagName).toBe('STRONG')
  })
})
