import { useCallback, useEffect, useState } from 'react'

import { prefersReducedMotion } from '@/platform/ui/motion'

import { fetchDashboard, type DashboardData } from './dashboard.api'

type DashboardState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: DashboardData }

export function useDashboard() {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<DashboardState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    fetchDashboard(controller.signal)
      .then((data) => {
        if (active) setState({ status: 'ready', data })
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', error })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [revision])

  const reload = useCallback(() => {
    setState({ status: 'loading' })
    setRevision((current) => current + 1)
  }, [])

  return { state, reload }
}

const COUNT_UP_MS = 900

/**
 * Animates a number from 0 to `target` once, easing out. Returns the target at once when motion is
 * reduced or animation frames are unavailable. Purely visual: render the exact value for assistive
 * technology separately.
 */
export function useCountUp(target: number): number {
  const [animate] = useState(() => typeof requestAnimationFrame === 'function' && !prefersReducedMotion())
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (!animate) return
    let frame = 0
    const start = performance.now()
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / COUNT_UP_MS)
      setValue(Math.round(target * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [animate, target])

  return animate ? value : target
}
