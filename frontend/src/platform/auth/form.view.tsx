import { Alert } from '@/platform/ui'

import { failureOf, type Failure } from './form'

type FormErrorProps = {
  /** Text of a check made in the browser, or of a failure already turned into text. */
  message?: string
  /** A failed request: its message and reference are shown. */
  error?: unknown
  /** A failure kept in state (see `failureOf`). */
  failure?: Failure
}

/** Error from the last submit or load; announced immediately, with the request's reference when there is one. */
export function FormError({ message, error, failure }: FormErrorProps) {
  const shown = failure ?? (error !== undefined && error !== null ? failureOf(error) : message ? { message } : undefined)
  if (!shown?.message) return null
  return (
    <Alert tone="danger" role="alert" reference={shown.reference}>
      {shown.message}
    </Alert>
  )
}
