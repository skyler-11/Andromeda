import { ChevronDownIcon } from '@heroicons/react/20/solid'
import type { ComponentPropsWithRef } from 'react'

import { cn } from '@/platform/ui/cn'

import { controlClasses } from './control.styles'
import { useFieldControl } from './field.hook'

export type SelectOption = { value: string; label: string; disabled?: boolean }

export type SelectProps = ComponentPropsWithRef<'select'> & {
  /** Rendered as <option>s; alternatively pass <option> children. */
  options?: readonly SelectOption[]
}

/** Native select: best keyboard, mobile and screen-reader support at no cost. */
export function Select({ options, className, children, ...props }: SelectProps) {
  const aria = useFieldControl(props)
  return (
    <div className="relative">
      <select {...props} {...aria} className={cn(controlClasses, 'appearance-none pr-9', className)}>
        {options?.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
        {children}
      </select>
      <ChevronDownIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-muted" />
    </div>
  )
}
