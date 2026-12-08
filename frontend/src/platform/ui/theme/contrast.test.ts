import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { contrastFailures, contrastRatio, parseTokens, resolveColor } from '@/test/contrast'

// Read from disk: Vitest does not load stylesheet contents, even with ?raw.
const tokens = readFileSync(resolve('src/platform/ui/theme/tokens.css'), 'utf8')

describe('design token contrast', () => {
  it('meets WCAG AA for text (4.5:1) and UI boundaries (3:1) in both themes', () => {
    expect(contrastFailures(tokens)).toEqual([])
  })

  it('keeps filled primary buttons readable: navy text on the light-blue brand fill', () => {
    const light = parseTokens(tokens).light
    const fill = resolveColor(light, '--app-action')
    expect(fill.toLowerCase()).toBe('#75c0ff')
    expect(contrastRatio(resolveColor(light, '--app-on-action'), fill)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio('#ffffff', fill)).toBeLessThan(4.5)
  })
})
