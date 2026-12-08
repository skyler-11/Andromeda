import type { ComponentPropsWithRef, ReactNode } from 'react'
import { useId } from 'react'

import { cn } from '@/platform/ui/cn'

export type CheckboxProps = Omit<ComponentPropsWithRef<'input'>, 'type'> & {
  label: ReactNode
  description?: ReactNode
}

export function Checkbox({ label, description, id, className, ...props }: CheckboxProps) {
  const generated = useId()
  const inputId = id ?? generated
  const descriptionId = description ? `${inputId}-description` : undefined
  return (
    <div className={cn('flex items-start gap-2', className)}>
      <input
        id={inputId}
        type="checkbox"
        aria-describedby={descriptionId}
        className="mt-0.5 size-4 shrink-0 accent-action-edge disabled:cursor-not-allowed"
        {...props}
      />
      <div className="text-sm">
        <label htmlFor={inputId} className="font-medium text-fg">
          {label}
        </label>
        {description && (
          <p id={descriptionId} className="text-fg-muted">
            {description}
          </p>
        )}
      </div>
    </div>
  )
}

export type RadioOption = { value: string; label: ReactNode; description?: ReactNode; disabled?: boolean }

type RadioGroupProps = {
  legend: ReactNode
  name: string
  options: readonly RadioOption[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  orientation?: 'vertical' | 'horizontal'
  /** Error for the whole group, e.g. from the server; described on the fieldset. */
  error?: ReactNode
  className?: string
}

/** Native radios in a fieldset: arrow keys move the selection, the legend names the group. */
export function RadioGroup({ legend, name, options, value, onChange, disabled, orientation = 'vertical', error, className }: RadioGroupProps) {
  const groupId = useId()
  const errorId = error ? `${groupId}-error` : undefined
  return (
    <fieldset disabled={disabled} aria-describedby={errorId} className={cn('space-y-2', className)}>
      <legend className="text-sm font-medium text-fg">{legend}</legend>
      <div className={cn('flex gap-3', orientation === 'vertical' ? 'flex-col' : 'flex-wrap gap-x-6')}>
        {options.map((option) => {
          const optionId = `${groupId}-${option.value}`
          const descriptionId = option.description ? `${optionId}-description` : undefined
          return (
            <div key={option.value} className="flex items-start gap-2">
              <input
                id={optionId}
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                disabled={option.disabled}
                aria-describedby={descriptionId}
                onChange={() => onChange(option.value)}
                className="mt-0.5 size-4 shrink-0 accent-action-edge"
              />
              <div className="text-sm">
                <label htmlFor={optionId} className="text-fg">
                  {option.label}
                </label>
                {option.description && (
                  <p id={descriptionId} className="text-fg-muted">
                    {option.description}
                  </p>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {error && (
        <p id={errorId} className="text-sm font-medium text-danger-soft-fg">
          {error}
        </p>
      )}
    </fieldset>
  )
}
