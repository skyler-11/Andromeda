import { ApiError } from '@/platform/api/client'

/** Server messages are written to be shown to users; anything else gets a generic message. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError && error.envelope ? error.message : 'Something went wrong. Try again.'
}
