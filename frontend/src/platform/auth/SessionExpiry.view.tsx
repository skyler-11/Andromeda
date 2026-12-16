import { useMemo, useState } from 'react'

import { extendSession } from '@/platform/api/client'
import { SessionExpiryWarning, UI_TEXT } from '@/platform/ui'

import type { Auth } from './auth.hook'
import { sessionDeadline, useActivityRenewal, useSessionCountdown } from './sessionExpiry.hook'

type SessionExpiryProps = {
  auth: Auth
  /** Ends the session here with reason `ended`, so sign-in says so and offers the page back. */
  endSession: () => void
}

/**
 * Warns before the signed-in session ends and ends it here when its deadline passes. Using the page
 * (clicks, keys, scrolling) renews the session quietly, so the warning means real inactivity.
 * "Stay signed in" refreshes the session (sharing any refresh already running); every successful
 * refresh, here or in another tab, moves the deadline and so closes the warning.
 */
export function SessionExpiry({ auth, endSession }: SessionExpiryProps) {
  const { state, signOut } = auth
  const session = state.status === 'signedIn' ? state.user.session : undefined
  const deadline = useMemo(() => sessionDeadline(session), [session])
  const secondsLeft = useSessionCountdown(deadline?.endsAt ?? null, endSession)
  // Keyed by deadline: a new deadline starts with a fresh dialog.
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)
  const [failedAt, setFailedAt] = useState<number | null>(null)
  const [pending, setPending] = useState(false)

  const endsAt = deadline?.endsAt ?? null
  const open = endsAt !== null && secondsLeft !== null && dismissedAt !== endsAt
  // Only the warning (or a session that cannot be extended) stops activity from renewing it.
  useActivityRenewal(session, secondsLeft === null && (deadline?.extendable ?? false), extendSession)

  async function stayIn() {
    if (pending) return
    setPending(true)
    setFailedAt(null)
    // A 401 ends the session through the client's listeners; a refresh moves the deadline.
    const outcome = await extendSession()
    setPending(false)
    if (outcome === 'failed') setFailedAt(endsAt)
  }

  return (
    <SessionExpiryWarning
      open={open}
      secondsLeft={secondsLeft ?? 0}
      extendable={deadline?.extendable ?? true}
      endsAt={endsAt === null ? undefined : new Date(endsAt)}
      pending={pending}
      error={failedAt !== null && failedAt === endsAt ? UI_TEXT.sessionExpiry.stayInFailed : undefined}
      onStayIn={() => void stayIn()}
      onDismiss={() => setDismissedAt(endsAt)}
      onSignOut={() => void signOut().catch(() => undefined)}
    />
  )
}
