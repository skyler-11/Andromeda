import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { applyDensity, DENSITY_STORAGE_KEY, readStoredDensity, saveStoredDensity } from './density'

describe('density before the first paint', () => {
  it('reads the local copy, falling back to Comfortable for anything unknown', () => {
    expect(readStoredDensity()).toBe('comfortable')
    window.localStorage.setItem(DENSITY_STORAGE_KEY, 'compact')
    expect(readStoredDensity()).toBe('compact')
    window.localStorage.setItem(DENSITY_STORAGE_KEY, 'cosy')
    expect(readStoredDensity()).toBe('comfortable')
  })

  it('keeps a copy only for a non-default density and clears it on sign-out', () => {
    saveStoredDensity('compact')
    expect(window.localStorage.getItem(DENSITY_STORAGE_KEY)).toBe('compact')
    saveStoredDensity('comfortable')
    expect(window.localStorage.getItem(DENSITY_STORAGE_KEY)).toBeNull()
    saveStoredDensity('compact')
    saveStoredDensity(null)
    expect(window.localStorage.getItem(DENSITY_STORAGE_KEY)).toBeNull()
  })

  it('switches the root attribute the density tokens follow', () => {
    const root = document.createElement('div')
    applyDensity('compact', root)
    expect(root).toHaveAttribute('data-density', 'compact')
    applyDensity('comfortable', root)
    expect(root).toHaveAttribute('data-density', 'comfortable')
  })

  // Read from disk: Vitest does not load stylesheet contents.
  const css = readFileSync(resolve('src/platform/ui/theme/tokens.css'), 'utf8')
  const block = (selector: RegExp) => {
    const body = selector.exec(css)?.[1] ?? ''
    return Object.fromEntries([...body.matchAll(/--density-([\w-]+):\s*(\d+)px;/g)].map((match) => [match[1], Number(match[2])]))
  }
  const comfortable = block(/:root\s*\{\s*(--density-row[^}]*)\}/)
  const compact = block(/\[data-density='compact'\]\s*\{([^}]*)\}/)

  it('keeps Comfortable exactly as the original look', () => {
    expect(comfortable).toEqual({
      row: 44,
      item: 12,
      'cell-x': 16,
      'cell-y': 8,
      control: 36,
      'control-sm': 32,
      card: 20,
      nav: 40,
      tile: 32,
      section: 24,
    })
  })

  it('makes every density token smaller in Compact, keeping targets at least 24px (WCAG 2.2)', () => {
    expect(Object.keys(compact).sort()).toEqual(Object.keys(comfortable).sort())
    for (const [name, value] of Object.entries(compact)) expect(value, name).toBeLessThan(comfortable[name] ?? 0)
    for (const target of ['row', 'control', 'control-sm', 'nav', 'tile']) expect(compact[target], target).toBeGreaterThanOrEqual(24)
    expect(compact).toMatchObject({ row: 36, item: 8 })
  })

  it('exposes each density token as a Tailwind spacing utility', () => {
    for (const name of Object.keys(comfortable)) expect(css).toContain(`--spacing-${name}: var(--density-${name});`)
  })
})