import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { MarkdownContent } from '@/platform/content/Markdown.view'
import { envelope, HOME_HEADING, metaEnvelope, stubApi, testUser } from '@/test/api'
import { WHATS_NEW_STORAGE_KEY } from '@/platform/whatsnew/whatsnew.hook'

import { App } from './App'

// Independent of the app's own CHANGELOG.md, which a new app starts empty.
vi.mock('virtual:app-changelog', () => ({
  default: readFileSync(resolve('src/test/fixtures/CHANGELOG.fixture.md'), 'utf8'),
}))

describe('release notes', () => {
  it('renders Markdown without raw HTML or script URLs', () => {
    render(
      <MarkdownContent>{'Hello <img src=x onerror="alert(1)"> [bad](javascript:alert(1)) [repo](docs/x.md)'}</MarkdownContent>,
    )
    expect(document.querySelector('img')).toBeNull()
    expect(screen.queryByRole('link', { name: 'bad' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'repo' })).toBeNull()
    expect(screen.getByText('repo')).toBeInTheDocument()
  })
})

describe("what's new", () => {
  function openApp() {
    window.history.pushState({}, '', '/')
    stubApi({
      '/api/v1/meta': { body: metaEnvelope() },
      '/api/v1/auth/me': envelope(testUser()),
      '/api/v1/dashboard': envelope({ cards: [] }),
    })
    render(<App />)
  }

  it('marks a new version in the account menu until the notes are opened', async () => {
    openApp()
    await screen.findByRole('heading', { name: HOME_HEADING })
    await userEvent.click(screen.getByRole('button', { name: 'Alice Doe' }))
    const item = await screen.findByRole('menuitem', { name: "What's new New" })

    await userEvent.click(item)
    expect(await screen.findByRole('heading', { level: 1, name: "What's new" })).toBeInTheDocument()
    expect(screen.getByText(/You are using version 0\.0\.0/)).toBeInTheDocument()
    // Release notes from the made-up history; an app's own CHANGELOG.md may have none yet.
    expect(screen.queryByText('No release notes yet')).not.toBeInTheDocument()
    expect(screen.getAllByText(/1\.3\.0/).length).toBeGreaterThan(0)
    expect(window.localStorage.getItem(WHATS_NEW_STORAGE_KEY)).toBe('0.0.0')

    await userEvent.click(screen.getByRole('button', { name: 'Alice Doe' }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByRole('menuitem', { name: "What's new" })).toBeInTheDocument()
  })

  it('shows nothing new once this version was seen in this browser', async () => {
    window.localStorage.setItem(WHATS_NEW_STORAGE_KEY, '0.0.0')
    openApp()
    await screen.findByRole('heading', { name: HOME_HEADING })
    await userEvent.click(screen.getByRole('button', { name: 'Alice Doe' }))
    expect(await screen.findByRole('menuitem', { name: "What's new" })).toBeInTheDocument()
  })

  it('opens help from the account menu, with topics for the role only', async () => {
    openApp()
    await screen.findByRole('heading', { name: HOME_HEADING })
    await userEvent.click(screen.getByRole('button', { name: 'Alice Doe' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Help' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Help' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Getting started/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Administration' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Managing users/ })).not.toBeInTheDocument()
  })
})
