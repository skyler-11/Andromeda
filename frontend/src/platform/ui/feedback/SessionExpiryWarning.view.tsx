import { ClockIcon } from '@heroicons/react/24/outline'
import { useRef } from 'react'

import { Button } from '@/platform/ui/core/Button.view'
import { Modal } from '@/platform/ui/core/Modal.view'
import { sessionExpiryMessage, UI_TEXT } from '@/platform/ui/ui.messages'

type SessionExpiryWarningProps = {
  open: boolean
  secondsLeft: number
  onStayIn: () => void
  onSignOut: () => void
}

/**
 * Warns before an idle session ends. Presentation only: the caller owns the countdown and the
 * refresh/sign-out calls. Escape counts as "stay signed in", the safe default.
 */
export function SessionExpiryWarning({ open, secondsLeft, onStayIn, onSignOut }: SessionExpiryWarningProps) {
  const stayRef = useRef<HTMLButtonElement>(null)
  return (
    <Modal
      open={open}
      onClose={onStayIn}
      role="alertdialog"
      size="sm"
      hideCloseButton
      initialFocus={stayRef}
      title={
        <span className="flex items-center gap-2">
          <ClockIcon className="size-5 text-accent" />
          {UI_TEXT.sessionExpiry.title}
        </span>
      }
      description={<span className="tabular-nums">{sessionExpiryMessage(secondsLeft)}</span>}
      footer={
        <>
          <Button variant="outline" onClick={onSignOut}>
            {UI_TEXT.sessionExpiry.signOut}
          </Button>
          <Button ref={stayRef} onClick={onStayIn}>
            {UI_TEXT.sessionExpiry.stayIn}
          </Button>
        </>
      }
    />
  )
}
