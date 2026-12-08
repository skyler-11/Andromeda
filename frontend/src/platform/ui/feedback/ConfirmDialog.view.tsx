import { useCallback, useRef, useState, type ReactNode } from 'react'

import { Button } from '@/platform/ui/core/Button.view'
import { Modal } from '@/platform/ui/core/Modal.view'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { ConfirmContext, type ConfirmOptions } from './confirm.hook'

export type ConfirmDialogProps = ConfirmOptions & {
  open: boolean
  onConfirm: () => void
  onCancel: () => void
  /** Disables both buttons while the confirmed action runs. */
  pending?: boolean
}

/** Focus starts on Cancel so Enter never confirms a destructive action by accident. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = UI_TEXT.confirm,
  cancelLabel = UI_TEXT.cancel,
  tone = 'primary',
  pending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      description={message}
      size="sm"
      role="alertdialog"
      hideCloseButton
      initialFocus={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} variant="outline" onClick={onCancel} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  )
}

type Request = { options: ConfirmOptions; resolve: (confirmed: boolean) => void }

/** Provides `useConfirm()`: `if (await confirm({ title: 'Delete?' })) ...`. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null)
  const pending = useRef<Request | null>(null)

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        pending.current?.resolve(false)
        pending.current = { options, resolve }
        setRequest(pending.current)
      }),
    [],
  )

  function settle(confirmed: boolean) {
    request?.resolve(confirmed)
    pending.current = null
    setRequest(null)
  }

  return (
    <ConfirmContext value={confirm}>
      {children}
      {request && (
        <ConfirmDialog {...request.options} open onConfirm={() => settle(true)} onCancel={() => settle(false)} />
      )}
    </ConfirmContext>
  )
}
