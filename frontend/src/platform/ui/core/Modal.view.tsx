import { Description, Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import { XMarkIcon } from '@heroicons/react/20/solid'
import type { FormEvent, ReactNode, Ref, RefObject } from 'react'

import { cn } from '@/platform/ui/cn'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { IconButton } from './Button.view'

export type ModalProps = {
  open: boolean
  /** Called on Escape, backdrop click and the close button. */
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** Buttons on the right of the footer; put the primary action last. */
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** Hide the close button when the footer offers the only ways out. */
  hideCloseButton?: boolean
  initialFocus?: RefObject<HTMLElement | null>
  /** "alertdialog" for confirmations that interrupt the user. */
  role?: 'dialog' | 'alertdialog'
  /**
   * Makes the body and footer one <form>, so a submit button in the footer submits it and Enter
   * in a field does too.
   */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void
  formRef?: Ref<HTMLFormElement>
  noValidate?: boolean
  /** While true, Escape and the backdrop do not close the dialog (e.g. a save is running). */
  busy?: boolean
  className?: string
}

const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-3xl' }

/**
 * Centered focus card (Raycast style): frosted backdrop, 16px corners, title and description,
 * body, and a footer with the actions on the right. Focus is trapped inside, Escape closes, and
 * focus returns to the trigger. It animates in and out.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  hideCloseButton = false,
  initialFocus,
  role = 'dialog',
  onSubmit,
  formRef,
  noValidate,
  busy = false,
  className,
}: ModalProps) {
  const close = busy ? () => undefined : onClose
  const content = (
    <>
      {children && <div className="px-6 pb-2">{children}</div>}
      {footer && <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border px-6 py-4">{footer}</div>}
    </>
  )
  return (
    <Dialog open={open} onClose={close} role={role} initialFocus={initialFocus} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 backdrop-scrim motion-fade" />
      <div className="fixed inset-0 flex items-end justify-center overflow-y-auto p-3 sm:items-center sm:p-6">
        <DialogPanel
          transition
          className={cn(
            'w-full rounded-xl border border-border bg-surface-raised text-fg shadow-float motion-pop',
            !footer && 'pb-4',
            widths[size],
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4">
            <div className="min-w-0 space-y-1">
              <DialogTitle className="text-section text-fg">{title}</DialogTitle>
              {description && <Description className="text-sm text-fg-muted">{description}</Description>}
            </div>
            {!hideCloseButton && (
              <IconButton icon={XMarkIcon} label={UI_TEXT.close} size="sm" tooltipPlacement="bottom" onClick={close} className="-mt-1 -mr-2" />
            )}
          </div>
          {onSubmit ? (
            <form ref={formRef} onSubmit={onSubmit} noValidate={noValidate}>
              {content}
            </form>
          ) : (
            content
          )}
        </DialogPanel>
      </div>
    </Dialog>
  )
}
