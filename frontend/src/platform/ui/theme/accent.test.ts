import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { contrastFailures } from '@/test/contrast'

import {
  ACCENT_PALETTES,
  accentProperties,
  applyAccent,
  bestLabel,
  deriveAccent,
  resolveAccent,
  scaleFrom,
  STEPS,
} from './accent'
import { contrast, hexToOklch, hexToRgb, luminance, mix, normalizeHex, oklchToHex, rgbToHex } from './color'

const read = (path: string) => readFileSync(resolve('src', path), 'utf8')
const tokens = read('platform/ui/theme/tokens.css')
const brand = read('app/brand.css')

/** The accent's properties as a stylesheet block, applied after the tokens like the runtime override. */
const asCss = (color: string) => {
  const accent = deriveAccent(color)
  if (!accent) throw new Error(`not a colour: ${color}`)
  return `:root { ${Object.entries(accentProperties(accent)).map(([name, value]) => `${name}: ${value};`).join(' ')} }`
}

// Deterministic pseudo-random colours (mulberry32), so a failure is reproducible.
function randomColours(count: number, seed = 20261208): string[] {
  let state = seed
  const next = () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
  return Array.from({ length: count }, () => `#${Math.floor(next() * 0xffffff).toString(16).padStart(6, '0')}`)
}

describe('colour maths', () => {
  it('parses and formats hex colours', () => {
    expect(normalizeHex(' #75C0FF ')).toBe('#75c0ff')
    expect(normalizeHex('75c0ff')).toBe('#75c0ff')
    for (const bad of ['#75c0f', '#75c0ffff', 'blue', '#ggg000', '']) expect(normalizeHex(bad)).toBeNull()
    expect(rgbToHex(hexToRgb('#2b2d80'))).toBe('#2b2d80')
  })

  it('computes WCAG luminance and contrast', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1)
    expect(luminance('#000000')).toBe(0)
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21)
    expect(contrast('#ffffff', '#ffffff')).toBe(1)
    // Known pair: the brand's navy label on the light-blue fill.
    expect(contrast('#2b2d80', '#75c0ff')).toBeCloseTo(6.0, 1)
  })

  it('mixes like CSS color-mix in sRGB', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mix('#75c0ff', '#ffffff', 0)).toBe('#ffffff')
  })

  it('round-trips through OKLCH', () => {
    for (const hex of ['#75c0ff', '#2b2d80', '#e11d48', '#808080', '#000000', '#ffffff']) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex)
    }
    expect(hexToOklch('#ffffff').l).toBeCloseTo(1, 3)
  })

  it('maps out-of-gamut colours into sRGB by reducing chroma', () => {
    const hex = oklchToHex({ l: 0.9, c: 0.4, h: 140 })
    expect(normalizeHex(hex)).toBe(hex)
    expect(hexToOklch(hex).l).toBeCloseTo(0.9, 2)
  })

  it('picks the label that reads better', () => {
    expect(bestLabel('#ffe000')).not.toBe('#ffffff')
    expect(bestLabel('#1e3a8a')).toBe('#ffffff')
  })
})

describe('derived accents', () => {
  it('derives eleven shades from light to dark with the base hue', () => {
    const scale = scaleFrom('#e11d48')
    const lightness = STEPS.map((step) => hexToOklch(scale[step]).l)
    expect(lightness).toEqual([...lightness].sort((a, b) => b - a))
    expect(Math.abs(hexToOklch(scale[500]).h - hexToOklch('#e11d48').h)).toBeLessThan(6)
  })

  it('keeps a colour that already works and reports no adjustment', () => {
    const accent = deriveAccent('#7c3aed')
    expect(accent?.light.action).toBe('#7c3aed')
    expect(accent?.light.onAction).toBe('#ffffff')
  })

  it('adjusts a colour that would be unreadable and says so', () => {
    const yellow = deriveAccent('#ffe000')
    expect(yellow?.adjusted).toBe(true)
    // Too pale for a boundary on white: the light theme uses a darker shade of the same hue.
    expect(contrast(yellow?.light.action ?? '', '#ffffff')).toBeGreaterThanOrEqual(3)
    expect(Math.abs(hexToOklch(yellow?.light.action ?? '').h - hexToOklch('#ffe000').h)).toBeLessThan(10)
    expect(yellow?.dark.action).toBe('#ffe000')

    const navy = deriveAccent('#14143c')
    expect(navy?.adjusted).toBe(true)
    expect(navy?.light.action).toBe('#14143c')
    expect(contrast(navy?.dark.action ?? '', '#111113')).toBeGreaterThanOrEqual(3)
  })

  it('rejects anything that is not #RRGGBB', () => {
    expect(deriveAccent('red')).toBeNull()
    expect(deriveAccent('#fff')).toBeNull()
  })

  it('resolves saved preferences, falling back to the brand for unknown names', () => {
    expect(resolveAccent(null, null)).toBeNull()
    expect(resolveAccent('no-such-palette', null)).toBeNull()
    expect(resolveAccent('custom', null)).toBeNull()
    expect(resolveAccent('custom', 'not-a-colour')).toBeNull()
    expect(resolveAccent('custom', '#7C3AED')?.base).toBe('#7c3aed')
    expect(resolveAccent('ocean', '#7c3aed')?.base).toBe('#2563eb')
  })

  it.each(ACCENT_PALETTES.map((palette) => [palette.id, palette.base]))(
    'curated palette %s meets every token contrast pair in both themes',
    (_id, base) => {
      expect(contrastFailures(tokens, brand, asCss(base))).toEqual([])
      expect(deriveAccent(base)?.light.action).toBe(base)
    },
  )

  it('corrects any custom colour so every token contrast pair passes in both themes', () => {
    const colours = ['#000000', '#ffffff', '#808080', '#75c0ff', '#ffe000', '#00ff00', '#ff00ff', '#14143c', ...randomColours(250)]
    const failing = colours.filter((colour) => contrastFailures(tokens, brand, asCss(colour)).length > 0)
    expect(failing).toEqual([])
  })

  it('sets and clears the properties on the root element', () => {
    const root = document.createElement('div')
    applyAccent(deriveAccent('#e11d48'), root)
    expect(root.style.getPropertyValue('--color-primary-500')).toMatch(/^#[0-9a-f]{6}$/)
    expect(root.style.getPropertyValue('--accent-action-light')).toBe('#e11d48')
    applyAccent(null, root)
    expect(root.getAttribute('style') ?? '').toBe('')
  })
})

describe('sidebar companion', () => {
  const surfaces = {
    light: ['#ffffff', '#f5f7fc', '#eef2f9'],
    dark: ['#0b0d20', '#0f1126', '#1b1e45', '#23275a', '#2a2d5c', '#232650'],
  }
  const tile = { light: (tone: string) => mix(tone, '#ffffff', 0.16), dark: (tone: string) => mix(tone, '#1b1e45', 0.28) }

  it.each([...ACCENT_PALETTES.map((palette) => palette.base), '#ffff66', '#f0f0f0', '#ff0000', '#101010'])(
    'keeps the icon at 3:1 on its tile and the surfaces, in both themes, for %s',
    (color) => {
      const accent = deriveAccent(color)
      if (!accent) throw new Error(`not a colour: ${color}`)
      for (const theme of ['light', 'dark'] as const) {
        const { fg, tone } = accent.companion[theme]
        for (const background of [tile[theme](tone), ...surfaces[theme]]) {
          expect(contrast(fg, background), `${theme} ${fg} on ${background}`).toBeGreaterThanOrEqual(3)
        }
      }
      expect(contrastFailures(tokens, brand, asCss(color))).toEqual([])
    },
  )

  it('shares the accent hue but is calmer', () => {
    const accent = deriveAccent('#e11d48')
    const tone = hexToOklch(accent?.companion.light.tone ?? '')
    const base = hexToOklch('#e11d48')
    expect(Math.abs(tone.h - base.h)).toBeLessThan(6)
    expect(tone.c).toBeLessThanOrEqual(base.c * 0.5)
  })

  it('falls back to the brand secondary tint without a personal accent', () => {
    expect(tokens).toMatch(/--accent-companion-fg-light: var\(--color-secondary-700\);/)
    expect(tokens).toMatch(/--accent-companion-tone-light: var\(--color-secondary-400\);/)
    expect(tokens).toMatch(/--accent-companion-fg-dark: var\(--color-secondary-200\);/)
    expect(tokens).toMatch(/--accent-companion-tone-dark: var\(--color-secondary-400\);/)
  })

  it('sets and clears the companion on the root element', () => {
    const root = document.createElement('div')
    applyAccent(deriveAccent('#b45309'), root)
    expect(root.style.getPropertyValue('--accent-companion-fg-dark')).toMatch(/^#[0-9a-f]{6}$/)
    expect(root.style.getPropertyValue('--accent-companion-tone-light')).toMatch(/^#[0-9a-f]{6}$/)
    applyAccent(null, root)
    expect(root.getAttribute('style') ?? '').toBe('')
  })
})

describe('top bar end', () => {
  const endOf = (color: string) => {
    const accent = deriveAccent(color)
    if (!accent) throw new Error(`not a colour: ${color}`)
    return accent.barEnd
  }

  it.each([...ACCENT_PALETTES.map((palette) => palette.base), '#ffff66', '#f0f0f0', '#ff0000', '#101010'])(
    'keeps white text at 4.5:1 or more for %s',
    (color) => {
      expect(contrast('#ffffff', endOf(color))).toBeGreaterThanOrEqual(4.5)
    },
  )

  it('is a shade of the accent', () => {
    expect(Math.abs(hexToOklch(endOf('#e11d48')).h - hexToOklch('#e11d48').h)).toBeLessThan(10)
  })

  it('replaces only the far end, so the brand navy start and middle stay', () => {
    const root = document.createElement('div')
    applyAccent(deriveAccent('#ffff66'), root)
    expect(root.style.getPropertyValue('--app-bar-to')).toMatch(/^#[0-9a-f]{6}$/)
    expect(root.style.getPropertyValue('--app-bar-from')).toBe('')
    expect(root.style.getPropertyValue('--app-bar-via')).toBe('')
    applyAccent(null, root)
    expect(root.style.getPropertyValue('--app-bar-to')).toBe('')
  })
})
