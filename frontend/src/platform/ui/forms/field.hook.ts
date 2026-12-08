import { createContext, useContext } from 'react'

export type FieldControl = {
  id: string
  describedBy: string | undefined
  invalid: boolean
  required: boolean | undefined
}

export const FieldContext = createContext<FieldControl | undefined>(undefined)

type ControlAria = {
  id?: string
  required?: boolean
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling'
}

/** Wire a control to its enclosing Field: id for the label, hint/error descriptions, invalid state. */
export function useFieldControl(props: ControlAria): ControlAria {
  const field = useContext(FieldContext)
  const describedBy = [field?.describedBy, props['aria-describedby']].filter(Boolean).join(' ')
  return {
    id: props.id ?? field?.id,
    required: props.required ?? field?.required,
    'aria-describedby': describedBy || undefined,
    'aria-invalid': props['aria-invalid'] ?? (field?.invalid ? true : undefined),
  }
}
