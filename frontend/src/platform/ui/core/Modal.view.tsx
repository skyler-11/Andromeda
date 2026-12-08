import { Description, Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import type { ReactNode, RefObject } from 'react'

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
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** Hide the close button when the footer offers the only ways out. */
  hideCloseButton?: boolean
  initialFocus?: RefObject<HTMLElement | null>
  /** "alertdialog" for confirmations that interrupt the user. */
  role?: 'dialog' | 'alertdialog'
  className?: string
}

const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-3xl' }

/** Accessible dialog: focus is trapped inside, Escape closes, focus returns to the trigger. */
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
  className,
}: ModalProps) {
  return (
    <Dialog open={open} onClose={onClose} role={role} initialFocus={initialFocus} className="relative z-50">
      <DialogBackdrop className="fixed inset-0 animate-fade-in bg-neutral-950/50 backdrop-blur-sm" />
      <div className="fixed inset-0 flex items-end justify-center overflow-y-auto p-4 sm:items-center">
        <DialogPanel
          className={cn(
            'w-full animate-pop-in rounded-2xl border border-border bg-surface-raised p-6 text-fg elevate-2xl',
            widths[size],
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <DialogTitle className="text-lg font-semibold tracking-tight">{title}</DialogTitle>
            {!hideCloseButton && (
              <IconButton icon={XMarkIcon} label={UI_TEXT.close} size="sm" tooltipPlacement="bottom" onClick={onClose} className="-mt-1 -mr-2" />
            )}
          </div>
          {description && <Description className="mt-2 text-sm text-fg-muted">{description}</Description>}
          {children && <div className="mt-4">{children}</div>}
          {footer && <div className="mt-6 flex flex-wrap justify-end gap-3">{footer}</div>}
        </DialogPanel>
      </div>
    </Dialog>
  )
}
