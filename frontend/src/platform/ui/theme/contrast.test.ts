import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { CONTRAST_PAIRS, contrastFailures, contrastRatio, parseTokens, resolveColor, TOPBAR_PAIRS } from '@/test/contrast'

// Read from disk: Vitest does not load stylesheet contents, even with ?raw.
const tokens = readFileSync(resolve('src/platform/ui/theme/tokens.css'), 'utf8')

const palette = (mode: 'light' | 'dark', names: string[]) => {
  const variables = parseTokens(tokens)[mode]
  return Object.fromEntries(names.map((name) => [name, resolveColor(variables, `--app-${name}`)]))
}

describe('design token contrast', () => {
  it('meets WCAG AA for text (4.5:1) and UI boundaries (3:1) in both themes, top bar included', () => {
    expect(contrastFailures(tokens)).toEqual([])
    // Every pair is checked in both themes, and the top bar's scope is found and checked too.
    expect(parseTokens(tokens).scopes.has('topbar')).toBe(true)
    expect(CONTRAST_PAIRS.length).toBeGreaterThan(130)
    expect(TOPBAR_PAIRS).toHaveLength(21)
  })

  it('implements the dark (default) cosmic navy palette of the design language', () => {
    expect(palette('dark', ['canvas', 'surface', 'surface-raised', 'inset', 'fg', 'fg-muted', 'action', 'on-action', 'gold'])).toEqual({
      canvas: '#0f1126',
      surface: '#1b1e45',
      'surface-raised': '#23275a',
      inset: '#0b0d20',
      fg: '#f4f7fb',
      'fg-muted': '#8e9bb5',
      action: '#75c0ff',
      'on-action': '#0f1126',
      gold: '#dbba67',
    })
  })

  it('implements the light palette, with darker link and gold values where sky and gold would fail', () => {
    expect(
      palette('light', ['canvas', 'surface', 'inset', 'border', 'border-strong', 'fg', 'fg-muted', 'action', 'on-action', 'accent', 'gold', 'gold-strong']),
    ).toEqual({
      canvas: '#f5f7fc',
      surface: '#ffffff',
      inset: '#eef2f9',
      border: '#dde3ef',
      'border-strong': '#7c8595',
      fg: '#11132e',
      'fg-muted': '#5b6683',
      action: '#75c0ff',
      'on-action': '#0f1126',
      accent: '#1f6fc2',
      gold: '#b08d3a',
      'gold-strong': '#8a6a1f',
    })
  })

  it('keeps filled primary buttons readable: navy text on the light-blue gradient, never white', () => {
    for (const mode of ['light', 'dark'] as const) {
      const variables = parseTokens(tokens)[mode]
      const navy = resolveColor(variables, '--app-on-action')
      for (const stop of ['--app-action', '--app-action-to', '--app-action-hover']) {
        expect(contrastRatio(navy, resolveColor(variables, stop))).toBeGreaterThanOrEqual(4.5)
      }
      expect(contrastRatio('#ffffff', resolveColor(variables, '--app-action'))).toBeLessThan(4.5)
    }
  })

  it('would report a top bar whose white text fails on a gradient stop', () => {
    const failures = contrastFailures(tokens, ':root { --app-bar-to: #75c0ff; }')
    expect(failures.some((failure) => failure.fg === 'topbar --app-fg' && failure.bg === '--app-bar-to')).toBe(true)
  })

  it('would report gold used as text on the light page', () => {
    const failures = contrastFailures(tokens, ':root, .light { --app-gold-strong: var(--color-gold-600); }')
    expect(failures).toContainEqual(expect.objectContaining({ mode: 'light', fg: '--app-gold-strong', bg: '--app-canvas' }))
  })
})
