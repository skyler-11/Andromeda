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

import { ErrorReference } from './ErrorReference.view'
import { noticeClasses, noticeIconClasses } from './tone'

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
  /** A request ID to quote to support, shown as "Reference: …" with a copy button. */
  reference?: string | null
}

/**
 * Calm inline notice: a 4% status wash, a hairline in the status colour and an icon. It has no
 * live role by default: pass role="alert" for errors that appear after an action, or
 * role="status" for confirmations, so screen readers announce them.
 */
export function Alert({ tone = 'info', title, onDismiss, reference, className, children, ...rest }: AlertProps) {
  const Icon = icons[tone]
  return (
    <div className={cn('flex gap-3 rounded-md border px-4 py-3 text-sm text-fg', noticeClasses[tone], className)} {...rest}>
      <Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', noticeIconClasses[tone])} />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'text-fg-muted' : undefined}>{children}</div>}
        {reference && <ErrorReference value={reference} />}
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label={UI_TEXT.dismiss} className="-m-1 self-start rounded-sm p-1 text-fg-muted hover:text-fg">
          <XMarkIcon aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  )
}
