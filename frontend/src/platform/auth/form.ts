import { ApiError } from '@/platform/api/client'
import { API_TEXT } from '@/platform/api/api.messages'
import type { ToastApi } from '@/platform/ui'

/**
 * Text for a failed request. Server messages are written to be shown to users; a rate limit names
 * the wait from `Retry-After`; anything else gets a generic message. Nothing is retried here.
 */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return API_TEXT.generic
  if (error.status === 429 && error.retryAfterSeconds !== undefined) return API_TEXT.rateLimited(error.retryAfterSeconds)
  return error.envelope ? error.message : API_TEXT.generic
}

/** The machine-readable code of an API error, for mapping errors to form fields. */
export function errorCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.errorCode : undefined
}

/** The failed request's ID, shown as "Reference: …" so users can quote it to support. */
export function errorReference(error: unknown): string | undefined {
  return error instanceof ApiError ? error.requestId : undefined
}

/** A failure as a form shows it: the message and, for API errors, the reference. */
export type Failure = { message: string; reference?: string }

export function failureOf(error: unknown): Failure {
  return { message: errorMessage(error), reference: errorReference(error) }
}

/** An error toast for a failed request, with its reference. */
export function toastFailure(toast: ToastApi, error: unknown, format: (message: string) => string = (message) => message): number {
  return toast.error(format(errorMessage(error)), { reference: errorReference(error) })
}
