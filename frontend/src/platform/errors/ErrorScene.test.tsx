import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ErrorScene } from './ErrorScene.view'
import { SCENE_KINDS } from './scenes'

describe('ErrorScene', () => {
  it('keeps every gradient reference pointing at its own scene when several share a page', () => {
    const { container } = render(
      <>
        {SCENE_KINDS.map((kind) => (
          <ErrorScene key={kind} kind={kind} />
        ))}
      </>,
    )
    const ids = [...container.querySelectorAll('[id]')].map((element) => element.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const svg of container.querySelectorAll('svg')) {
      const own = new Set([...svg.querySelectorAll('[id]')].map((element) => element.id))
      const references = [...svg.querySelectorAll('[fill^="url(#"]')].map((element) => element.getAttribute('fill')!.slice(5, -1))
      expect(references.length).toBeGreaterThan(0)
      expect(references.filter((id) => !own.has(id))).toEqual([])
    }
  })
})
