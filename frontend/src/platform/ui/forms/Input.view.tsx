import type { ComponentPropsWithRef } from 'react'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'

import { controlClasses } from './control.styles'
import { useFieldControl } from './field.hook'

export type InputProps = ComponentPropsWithRef<'input'> & {
  /** Decorative icon inside the field, before the text (e.g. on the sign-in form). */
  icon?: IconComponent
}

/** Text-like input. Inside a Field it is labelled and described automatically. */
export function Input({ className, icon: Icon, ...props }: InputProps) {
  const aria = useFieldControl(props)
  const input = <input {...props} {...aria} className={cn(controlClasses, Icon && 'pl-9', className)} />
  if (!Icon) return input
  return (
    <div className="relative">
      <Icon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted" />
      {input}
    </div>
  )
}

export type DateInputProps = Omit<InputProps, 'type' | 'icon'>

/** Native date picker: keyboard accessible and localised by the browser. Value is `YYYY-MM-DD`. */
export function DateInput(props: DateInputProps) {
  return <Input {...props} type="date" />
}

export type TextareaProps = ComponentPropsWithRef<'textarea'>

export function Textarea({ className, rows = 4, ...props }: TextareaProps) {
  const aria = useFieldControl(props)
  return <textarea rows={rows} {...props} {...aria} className={cn(controlClasses, 'py-2', className)} />
}
