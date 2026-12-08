import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'

import { remoteState } from '@/platform/api/query'
import { prefersReducedMotion } from '@/platform/ui/motion'

import { fetchDashboard } from './dashboard.api'

export const DASHBOARD_KEY = ['dashboard'] as const

export function useDashboard() {
  const query = useQuery({ queryKey: DASHBOARD_KEY, queryFn: ({ signal }) => fetchDashboard(signal) })
  const { refetch } = query
  const reload = useCallback(() => void refetch(), [refetch])
  return { state: remoteState(query), reload }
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
