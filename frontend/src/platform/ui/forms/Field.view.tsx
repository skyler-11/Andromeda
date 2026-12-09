import { useId, type ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'

import { FieldContext } from './field.hook'

type FieldProps = {
  label: ReactNode
  /** One Input, Textarea, Select, DateInput or SearchInput; it picks up the id and descriptions. */
  children: ReactNode
  hint?: ReactNode
  /** Error text; also marks the control `aria-invalid`. */
  error?: ReactNode
  required?: boolean
  /** Control id; generated when omitted. */
  id?: string
  className?: string
}

/** Label, hint and error around one control, with `for`, `aria-describedby` and `aria-invalid` wired. */
export function Field({ label, children, hint, error, required, id, className }: FieldProps) {
  const generated = useId()
  const controlId = id ?? generated
  const hintId = hint ? `${controlId}-hint` : undefined
  const errorId = error ? `${controlId}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className={cn('space-y-[calc(var(--spacing-item)/2)]', className)}>
      <div className="flex gap-1 text-sm font-medium text-fg">
        <label htmlFor={controlId}>{label}</label>
        {required && (
          <span aria-hidden="true" className="text-danger-soft-fg">
            *
          </span>
        )}
      </div>
      <FieldContext value={{ id: controlId, describedBy, invalid: Boolean(error), required }}>{children}</FieldContext>
      {hint && (
        <p id={hintId} className="text-xs text-fg-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs font-medium text-danger-soft-fg">
          {error}
        </p>
      )}
    </div>
  )
}
