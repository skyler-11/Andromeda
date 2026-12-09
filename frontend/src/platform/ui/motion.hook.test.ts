import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { staggerStyle, watchPageVisibility } from './motion'
import { useCountUp, useFirstReveal } from './motion.hook'

function reduceMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce && query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} }))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  reduceMotion(false)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useCountUp', () => {
  it('counts from 0 up to the target, easing out, then holds it', () => {
    const { result } = renderHook(() => useCountUp(200))
    expect(result.current).toBe(0)
    act(() => void vi.advanceTimersByTime(450))
    // Half-way through the time, an ease-out is well past half-way of the value.
    expect(result.current).toBeGreaterThan(100)
    expect(result.current).toBeLessThan(200)
    act(() => void vi.advanceTimersByTime(600))
    expect(result.current).toBe(200)
  })

  it('keeps the requested decimals', () => {
    const { result } = renderHook(() => useCountUp(12.34, { decimals: 1, durationMs: 100 }))
    act(() => void vi.advanceTimersByTime(48))
    expect(Number.isInteger(result.current * 10)).toBe(true)
    act(() => void vi.advanceTimersByTime(100))
    expect(result.current).toBe(12.34)
  })

  it('shows a changed target at once instead of counting again', () => {
    const { result, rerender } = renderHook(({ target }) => useCountUp(target), { initialProps: { target: 50 } })
    act(() => void vi.advanceTimersByTime(1000))
    rerender({ target: 75 })
    expect(result.current).toBe(75)
  })

  it('returns the target at once under reduced motion', () => {
    reduceMotion(true)
    const { result } = renderHook(() => useCountUp(42))
    expect(result.current).toBe(42)
  })
})

describe('useFirstReveal', () => {
  it('is true once, from when content first shows until the stagger has played', () => {
    const { result, rerender } = renderHook(({ ready }) => useFirstReveal(ready), { initialProps: { ready: false } })
    expect(result.current).toBe(false)
    rerender({ ready: true })
    expect(result.current).toBe(true)
    act(() => void vi.advanceTimersByTime(1000))
    expect(result.current).toBe(false)
    rerender({ ready: false })
    rerender({ ready: true })
    expect(result.current).toBe(false)
  })

  it('never reveals under reduced motion', () => {
    reduceMotion(true)
    const { result } = renderHook(() => useFirstReveal(true))
    expect(result.current).toBe(false)
  })
})

describe('motion helpers', () => {
  it('caps the stagger index at 12', () => {
    expect(staggerStyle(3)).toEqual({ '--stagger-index': 3 })
    expect(staggerStyle(40)).toEqual({ '--stagger-index': 12 })
  })

  it('marks the page hidden while the tab is in the background', () => {
    const root = document.createElement('html')
    let state: DocumentVisibilityState = 'visible'
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => state)
    const stop = watchPageVisibility(root)
    expect(root.hasAttribute('data-page-hidden')).toBe(false)
    state = 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
    expect(root.hasAttribute('data-page-hidden')).toBe(true)
    stop()
    expect(root.hasAttribute('data-page-hidden')).toBe(false)
  })
})
