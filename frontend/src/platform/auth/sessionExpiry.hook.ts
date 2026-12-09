import { useEffect, useEffectEvent, useState } from 'react'

import type { CurrentUser } from './auth.api'

/** How long before a session ends its warning appears, in seconds. */
export const SESSION_WARNING_LEAD_SECONDS = 120

// setTimeout's longest delay (about 24.8 days); a longer wait simply re-checks when it fires.
const MAX_TIMER_MS = 2 ** 31 - 1

export type SessionDeadline = {
  /** When the session ends (epoch milliseconds): the earlier of its idle and absolute deadlines. */
  endsAt: number
  /** Whether a refresh can push the end back, i.e. the idle deadline comes first. */
  extendable: boolean
}

export function sessionDeadline(session: CurrentUser['session'] | undefined): SessionDeadline | null {
  if (!session) return null
  const idle = Date.parse(session.idleExpiresAt)
  const absolute = Date.parse(session.expiresAt)
  if (Number.isNaN(idle) || Number.isNaN(absolute)) return null
  return { endsAt: Math.min(idle, absolute), extendable: absolute > idle }
}

type Tick = { endsAt: number; secondsLeft: number | null }

/**
 * Whole seconds left once `endsAt` is within the warning lead time (null before then, or without a
 * deadline), calling `onEnd` when it passes.
 *
 * The deadlines are the server's clock and are compared with this device's. A small skew only
 * moves the warning a little; the server stays the authority and ends the session on its own
 * schedule. A deadline that is already past when it arrives means this device's clock is ahead of
 * the server's (a session the server just reported cannot have ended), so it is ignored rather than
 * signing the user out at once on every sign-in.
 */
export function useSessionCountdown(endsAt: number | null, onEnd: () => void): number | null {
  const [tick, setTick] = useState<Tick | null>(null)
  const end = useEffectEvent(onEnd)

  useEffect(() => {
    if (endsAt === null) return
    let timer: number | undefined
    let first = true
    const check = () => {
      window.clearTimeout(timer)
      const left = endsAt - Date.now()
      const fresh = first
      first = false
      if (left <= 0) {
        setTick({ endsAt, secondsLeft: null })
        if (!fresh) end()
        return
      }
      const lead = SESSION_WARNING_LEAD_SECONDS * 1000
      if (left > lead) {
        setTick({ endsAt, secondsLeft: null })
        timer = window.setTimeout(check, Math.min(left - lead, MAX_TIMER_MS))
        return
      }
      setTick({ endsAt, secondsLeft: Math.ceil(left / 1000) })
      // Next whole second, so the display changes in step with the clock.
      timer = window.setTimeout(check, left % 1000 || 1000)
    }
    timer = window.setTimeout(check, 0)
    // Hidden or sleeping tabs run timers late: check again as soon as the tab is visible.
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [endsAt])

  return tick?.endsAt === endsAt ? tick.secondsLeft : null
}
