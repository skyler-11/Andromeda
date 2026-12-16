import { useEffect, useEffectEvent, useRef, useState } from 'react'

import type { CurrentUser } from './auth.api'

/** How long before a session ends its warning appears, in seconds. */
export const SESSION_WARNING_LEAD_SECONDS = 60

/** At most one quiet renewal per this many milliseconds while the user is active. */
export const ACTIVITY_RENEWAL_INTERVAL_MS = 60_000

// Deliberate input only: a pointer resting on the page is not someone using it.
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const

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

/**
 * Keeps a session alive while someone is using the page: a click, key press, scroll or touch
 * renews it quietly, at most once per `ACTIVITY_RENEWAL_INTERVAL_MS`. The interval restarts
 * whenever the session changes, so a refresh here, in another tab or by sign-in counts as renewal.
 * `renew` is not called while `enabled` is false (for example while the warning asks the user).
 */
export function useActivityRenewal(session: CurrentUser['session'] | undefined, enabled: boolean, renew: () => Promise<unknown>) {
  const lastRenewal = useRef(0)
  const pending = useRef(false)
  const onActivity = useEffectEvent(() => {
    if (!enabled || pending.current || Date.now() - lastRenewal.current < ACTIVITY_RENEWAL_INTERVAL_MS) return
    lastRenewal.current = Date.now()
    pending.current = true
    // A lost session ends through the client's listeners; any other failure waits for the next try.
    void renew()
      .catch(() => undefined)
      .finally(() => {
        pending.current = false
      })
  })

  useEffect(() => {
    lastRenewal.current = Date.now()
  }, [session])

  const signedIn = session !== undefined
  useEffect(() => {
    if (!signedIn) return
    const listener = () => onActivity()
    const options = { capture: true, passive: true }
    ACTIVITY_EVENTS.forEach((type) => window.addEventListener(type, listener, options))
    return () => ACTIVITY_EVENTS.forEach((type) => window.removeEventListener(type, listener, options))
  }, [signedIn])
}
