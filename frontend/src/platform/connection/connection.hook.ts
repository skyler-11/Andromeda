import { useEffect, useEffectEvent, useState } from 'react'

import { isServerReady, onConnectionProblem } from '@/platform/api/client'

/** How often `/health/ready` is asked while the server seems away (e.g. restarting behind IIS). */
export const RECONNECT_POLL_MS = 5000

/**
 * Calls `onBack` once `/health/ready` answers, checking every RECONNECT_POLL_MS and at once when
 * the browser comes back online or the tab becomes visible. Stops after calling it.
 */
export function useServerBack(active: boolean, onBack: () => void): void {
  const back = useEffectEvent(onBack)

  useEffect(() => {
    if (!active) return
    let waiting = true
    let checking = false
    const check = () => {
      if (checking) return
      checking = true
      void isServerReady().then((ready) => {
        checking = false
        if (!waiting || !ready) return
        waiting = false
        back()
      })
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    const timer = window.setInterval(check, RECONNECT_POLL_MS)
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      waiting = false
      window.clearInterval(timer)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active])
}

/**
 * True from the first network failure or 502/503/504 (an unreachable server or database) until
 * `/health/ready` answers again. Failed requests are not retried: the user repeats an action once
 * the banner is gone.
 */
export function useReconnecting(): boolean {
  const [reconnecting, setReconnecting] = useState(false)

  useEffect(() => onConnectionProblem(() => setReconnecting(true)), [])
  useServerBack(reconnecting, () => setReconnecting(false))

  return reconnecting
}
