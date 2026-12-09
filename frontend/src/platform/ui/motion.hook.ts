import { useEffect, useState } from 'react'

import { prefersReducedMotion, STAGGER_CAP } from './motion'

const COUNT_UP_MS = 900

type CountUpOptions = {
  /** How long the count takes; 900ms by default. */
  durationMs?: number
  /** Decimal places of the in-between values; 0 rounds to whole numbers. */
  decimals?: number
}

/**
 * Counts a number up from 0 to `target` once, on mount, easing out. Later changes of `target`
 * show at once (a refresh should not replay the count). Returns the target at once under reduced
 * motion or without animation frames. Purely visual: give assistive technology the exact value
 * separately (e.g. the number in an `sr-only` span and the counting one `aria-hidden`).
 */
export function useCountUp(target: number, { durationMs = COUNT_UP_MS, decimals = 0 }: CountUpOptions = {}): number {
  const [animate] = useState(() => typeof requestAnimationFrame === 'function' && !prefersReducedMotion())
  const [first] = useState(target)
  const [value, setValue] = useState<number | null>(animate ? 0 : null)

  useEffect(() => {
    if (!animate) return
    const factor = 10 ** decimals
    let frame = 0
    const start = performance.now()
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs)
      if (progress >= 1) {
        setValue(null)
        return
      }
      setValue(Math.round(first * (1 - (1 - progress) ** 3) * factor) / factor)
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [animate, first, durationMs, decimals])

  return value === null || target !== first ? target : value
}

// Long enough for the last staggered item (STAGGER_CAP steps of 40ms) plus its own entrance.
const REVEAL_MS = STAGGER_CAP * 40 + 350

/**
 * True while content shows for the first time, so a list can stagger its entrance once: it turns
 * true when `ready` first becomes true and false for good about 0.8s later. Always false under
 * reduced motion. Pair with `staggerStyle(index)` and `animate-row-enter` / `animate-list-item-in`.
 */
export function useFirstReveal(ready: boolean, durationMs = REVEAL_MS): boolean {
  const [allowed] = useState(() => !prefersReducedMotion())
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!allowed || !ready || done) return
    const timer = setTimeout(() => setDone(true), durationMs)
    return () => clearTimeout(timer)
  }, [allowed, ready, done, durationMs])

  return allowed && ready && !done
}
