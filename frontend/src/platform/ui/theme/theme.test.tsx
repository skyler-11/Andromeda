import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { THEME_STORAGE_KEY } from './theme'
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
  it('switches between light and dark and remembers the choice', async () => {
    stubSystemScheme(false)
    const { unmount } = renderToggle()
    expect(root).not.toHaveClass('dark')

    await chooseMode('Dark')
    expect(root).toHaveClass('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(screen.getByRole('button', { name: 'Colour theme: Dark' })).toBeInTheDocument()

    unmount()
    root.classList.remove('dark')
    renderToggle()
    expect(root).toHaveClass('dark')

    await chooseMode('Light')
    expect(root).not.toHaveClass('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
  })

  it('follows the operating system live in system mode, and only then', async () => {
    const setSystemDark = stubSystemScheme(false)
    renderToggle()
    expect(screen.getByRole('button', { name: 'Colour theme: System' })).toBeInTheDocument()

    setSystemDark(true)
    expect(root).toHaveClass('dark')
    setSystemDark(false)
    expect(root).not.toHaveClass('dark')

    await chooseMode('Light')
    setSystemDark(true)
    expect(root).not.toHaveClass('dark')
  })

  it('ignores an invalid stored value and works when storage is unavailable', async () => {
    stubSystemScheme(true)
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
    expect(screen.getByRole('button', { name: 'Colour theme: System' })).toBeInTheDocument()
    await chooseMode('Light')
    expect(root).not.toHaveClass('dark')
    getItem.mockRestore()
    setItem.mockRestore()
  })
})
