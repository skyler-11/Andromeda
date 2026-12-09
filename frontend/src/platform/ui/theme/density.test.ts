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

  it('defines the design language rows: 44px Comfortable, 36px Compact, both above the 24px target minimum', () => {
    // Read from disk: Vitest does not load stylesheet contents.
    const css = readFileSync(resolve('src/platform/ui/theme/tokens.css'), 'utf8')
    expect(css).toMatch(/:root\s*\{\s*--density-row:\s*44px;\s*--density-item:\s*12px;\s*\}/)
    expect(css).toMatch(/\[data-density='compact'\]\s*\{\s*--density-row:\s*36px;\s*--density-item:\s*8px;\s*\}/)
  })
})
