import { useEffect, useState } from 'react'

import { isServerLive, onConnectionProblem } from '@/platform/api/client'

/** How often `/health/live` is asked while the server seems away (e.g. restarting behind IIS). */
export const RECONNECT_POLL_MS = 5000

/**
 * True from the first network failure or 502/503/504 until `/health/live` answers again. Failed
 * requests are not retried: the user repeats an action once the banner is gone.
 */
export function useReconnecting(): boolean {
  const [reconnecting, setReconnecting] = useState(false)

  useEffect(() => onConnectionProblem(() => setReconnecting(true)), [])

  useEffect(() => {
    if (!reconnecting) return
    let active = true
    const timer = window.setInterval(() => {
      void isServerLive().then((live) => {
        if (active && live) setReconnecting(false)
      })
    }, RECONNECT_POLL_MS)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [reconnecting])

  return reconnecting
}
