import type { ComponentPropsWithRef } from 'react'

import { cn } from '@/platform/ui/cn'

import { controlClasses } from './control.styles'
import { useFieldControl } from './field.hook'

export type InputProps = ComponentPropsWithRef<'input'>

/** Text-like input. Inside a Field it is labelled and described automatically. */
export function Input({ className, ...props }: InputProps) {
  const aria = useFieldControl(props)
  return <input {...props} {...aria} className={cn(controlClasses, className)} />
}

export type DateInputProps = Omit<InputProps, 'type'>

/** Native date picker: keyboard accessible and localised by the browser. Value is `YYYY-MM-DD`. */
export function DateInput(props: DateInputProps) {
  return <Input {...props} type="date" />
}

export type TextareaProps = ComponentPropsWithRef<'textarea'>

export function Textarea({ className, rows = 4, ...props }: TextareaProps) {
  const aria = useFieldControl(props)
  return <textarea rows={rows} {...props} {...aria} className={cn(controlClasses, className)} />
}
