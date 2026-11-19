import { ApiError } from '@/platform/api/client'

export const labelClass = 'block text-sm font-medium text-slate-700'
export const inputClass =
  'block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900'
export const primaryButtonClass =
  'w-full rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60'

/** Server messages are written to be shown to users; anything else gets a generic message. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError && error.envelope ? error.message : 'Something went wrong. Try again.'
}
