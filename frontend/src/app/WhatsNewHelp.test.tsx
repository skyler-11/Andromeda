import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { MarkdownContent } from '@/platform/content/Markdown.view'
import { envelope, HOME_HEADING, metaEnvelope, stubApi, testUser } from '@/test/api'
import { releaseNotes } from '@/platform/whatsnew/changelog'
import { WHATS_NEW_STORAGE_KEY } from '@/platform/whatsnew/whatsnew.hook'

import { App } from './App'

const CHANGELOG = `# Changelog

Developer notes with a [repository link](docs/RELEASING.md).

## [Unreleased]

## [1.2.0] - 2026-11-30

### Added

- Personalize.

## [1.1.0] - 2026-10-01

- Fixes.

[1.2.0]: https://example.test/compare/v1.1.0...v1.2.0
`

describe('release notes', () => {
  it('keeps the version sections that say something, without link brackets or definitions', () => {
    expect(releaseNotes(CHANGELOG)).toBe('## 1.2.0 - 2026-11-30\n\n### Added\n\n- Personalize.\n\n## 1.1.0 - 2026-10-01\n\n- Fixes.')
    expect(releaseNotes('# Changelog\n\nNothing yet.\n\n## [Unreleased]\n')).toBe('')
  })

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
