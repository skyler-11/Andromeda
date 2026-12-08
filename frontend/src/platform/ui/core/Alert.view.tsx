import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  XCircleIcon,
  XMarkIcon,
} from '@heroicons/react/20/solid'
import type { ComponentPropsWithRef, ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { toneClasses } from './tone'

export type AlertTone = 'info' | 'success' | 'warning' | 'danger'

const icons = {
  info: InformationCircleIcon,
  success: CheckCircleIcon,
  warning: ExclamationTriangleIcon,
  danger: XCircleIcon,
}

export type AlertProps = Omit<ComponentPropsWithRef<'div'>, 'title'> & {
  tone?: AlertTone
  title?: ReactNode
  /** Shows a dismiss button. */
  onDismiss?: () => void
}

/**
 * Inline message. It has no live role by default: pass role="alert" for errors that appear after
 * an action, or role="status" for confirmations, so screen readers announce them.
 */
export function Alert({ tone = 'info', title, onDismiss, className, children, ...rest }: AlertProps) {
  const Icon = icons[tone]
  return (
    <div className={cn('flex gap-3 rounded-xl border px-4 py-3 text-sm', toneClasses[tone], className)} {...rest}>
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div>{children}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={UI_TEXT.dismiss}
          className="-m-1 self-start rounded p-1 hover:bg-surface-muted/40"
        >
          <XMarkIcon aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  )
}
