import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_PREFERENCES } from '@/platform/preferences/preferences.api'

import { readThemeMode, THEME_STORAGE_KEY } from './theme'
import { ThemeProvider } from './ThemeProvider.view'
import { ThemeToggle } from './ThemeToggle.view'

type ChangeListener = (event: MediaQueryListEvent) => void

/** A controllable `prefers-color-scheme: dark` media query. */
function stubSystemScheme(dark: boolean) {
  const listeners = new Set<ChangeListener>()
  const query = {
    matches: dark,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_: string, listener: ChangeListener) => listeners.add(listener),
    removeEventListener: (_: string, listener: ChangeListener) => listeners.delete(listener),
  }
  vi.stubGlobal('matchMedia', () => query)
  return (nextDark: boolean) => {
    query.matches = nextDark
    act(() => listeners.forEach((listener) => listener({ matches: nextDark } as MediaQueryListEvent)))
  }
}

function renderToggle() {
  return render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  )
}

async function chooseMode(label: 'Light' | 'Dark' | 'System') {
  await userEvent.click(screen.getByRole('button', { name: /^Colour theme/ }))
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${label}`) }))
}

const root = document.documentElement

describe('theme', () => {
  it('is dark by default, even when the operating system prefers light', () => {
    stubSystemScheme(false)
    expect(readThemeMode()).toBe('dark')
    expect(DEFAULT_PREFERENCES.theme).toBe('dark')
    renderToggle()
    expect(root).toHaveClass('dark')
    expect(screen.getByRole('button', { name: 'Colour theme: Dark' })).toBeInTheDocument()
    // Nothing is stored until the user chooses: a later default change still reaches them.
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
  })

  it('ships the page dark before any script runs', () => {
    const html = readFileSync(resolve('index.html'), 'utf8')
    expect(html).toMatch(/<html[^>]*class="dark"/)
    expect(html).toContain('<meta name="color-scheme" content="dark light" />')
  })

  it('switches between light and dark and remembers the choice', async () => {
    stubSystemScheme(false)
    const { unmount } = renderToggle()
    expect(root).toHaveClass('dark')

    await chooseMode('Light')
    expect(root).not.toHaveClass('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(screen.getByRole('button', { name: 'Colour theme: Light' })).toBeInTheDocument()

    unmount()
    root.classList.add('dark')
    renderToggle()
    expect(root).not.toHaveClass('dark')

    await chooseMode('Dark')
    expect(root).toHaveClass('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
  })

  it('follows the operating system live in system mode, and only then', async () => {
    const setSystemDark = stubSystemScheme(false)
    renderToggle()
    await chooseMode('System')
    expect(screen.getByRole('button', { name: 'Colour theme: System' })).toBeInTheDocument()
    expect(root).not.toHaveClass('dark')

    setSystemDark(true)
    expect(root).toHaveClass('dark')
    setSystemDark(false)
    expect(root).not.toHaveClass('dark')

    await chooseMode('Light')
    setSystemDark(true)
    expect(root).not.toHaveClass('dark')
  })

  it('ignores an invalid stored value and works when storage is unavailable', async () => {
    stubSystemScheme(false)
    window.localStorage.setItem(THEME_STORAGE_KEY, 'purple')
    const { unmount } = renderToggle()
    expect(root).toHaveClass('dark')
    unmount()

    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    renderToggle()
    expect(screen.getByRole('button', { name: 'Colour theme: Dark' })).toBeInTheDocument()
    await chooseMode('Light')
    expect(root).not.toHaveClass('dark')
    getItem.mockRestore()
    setItem.mockRestore()
  })
})
