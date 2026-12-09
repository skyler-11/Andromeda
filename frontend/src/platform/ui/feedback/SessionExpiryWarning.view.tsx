import { ClockIcon } from '@heroicons/react/24/outline'
import { useRef } from 'react'

import { Alert } from '@/platform/ui/core/Alert.view'
import { Button } from '@/platform/ui/core/Button.view'
import { Modal } from '@/platform/ui/core/Modal.view'
import { sessionExpiryMessage, sessionLimitMessage, UI_TEXT } from '@/platform/ui/ui.messages'

type SessionExpiryWarningProps = {
  open: boolean
  secondsLeft: number
  onStayIn: () => void
  onSignOut: () => void
  /**
   * False when the session's absolute limit binds: no "Stay signed in", the dialog says when it
   * ends instead, and its OK button (or Escape) calls `onDismiss`.
   */
  extendable?: boolean
  /** When the session ends; shown as a time when it cannot be extended. */
  endsAt?: Date
  onDismiss?: () => void
  /** While a stay-signed-in request runs: the button spins and Escape does nothing. */
  pending?: boolean
  /** Shown in the dialog when staying signed in failed for a reason other than a lost session. */
  error?: string
}

/**
 * Warns before a session ends. Presentation only: the caller owns the countdown and the
 * refresh/sign-out calls. Escape counts as "stay signed in", the safe default. The countdown is
 * part of the dialog's description, announced when the dialog opens rather than every second.
 */
export function SessionExpiryWarning({
  open,
  secondsLeft,
  onStayIn,
  onSignOut,
  extendable = true,
  endsAt,
  onDismiss,
  pending = false,
  error,
}: SessionExpiryWarningProps) {
  const primaryRef = useRef<HTMLButtonElement>(null)
  const dismiss = onDismiss ?? (() => undefined)
  const message = !extendable && endsAt ? sessionLimitMessage(secondsLeft, endsAt) : sessionExpiryMessage(secondsLeft)
  return (
    <Modal
      open={open}
      onClose={extendable ? onStayIn : dismiss}
      role="alertdialog"
      size="sm"
      hideCloseButton
      busy={pending}
      initialFocus={primaryRef}
      title={
        <span className="flex items-center gap-2">
          <ClockIcon aria-hidden="true" className="size-5 text-accent" />
          {extendable ? UI_TEXT.sessionExpiry.title : UI_TEXT.sessionExpiry.limitTitle}
        </span>
      }
      description={<span className="tabular-nums">{message}</span>}
      footer={
        <>
          <Button variant="outline" onClick={onSignOut} disabled={pending}>
            {UI_TEXT.sessionExpiry.signOut}
          </Button>
          {extendable ? (
            <Button ref={primaryRef} onClick={onStayIn} loading={pending}>
              {UI_TEXT.sessionExpiry.stayIn}
            </Button>
          ) : (
            <Button ref={primaryRef} onClick={dismiss}>
              {UI_TEXT.sessionExpiry.acknowledge}
            </Button>
          )}
        </>
      }
    >
      {error && (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      )}
    </Modal>
  )
}
