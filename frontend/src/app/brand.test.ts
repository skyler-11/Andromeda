import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { contrastFailures } from '@/test/contrast'

// Read from disk: Vitest does not load stylesheet contents, even with ?raw.
const read = (path: string) => readFileSync(resolve('src', path), 'utf8')
const tokens = read('platform/ui/theme/tokens.css')
const brand = read('app/brand.css')

// Guards re-branding: a new palette in brand.css must keep text and focus contrast accessible.
describe('app brand', () => {
  it('keeps the platform contrast guarantees with this app’s colours', () => {
    expect(contrastFailures(tokens, brand)).toEqual([])
  })
})
