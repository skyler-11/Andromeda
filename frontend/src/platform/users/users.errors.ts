import { ApiError } from '@/platform/api/client'
import { errorCode, errorMessage, failureOf, type Failure } from '@/platform/auth/form'

import { USERS_ERROR_CODES, USERS_TEXT } from './users.messages'

export type PasswordFieldErrors = { email?: string; delivery?: string; password?: string }
export type UserFieldErrors = PasswordFieldErrors & { username?: string; displayName?: string }

const NAME_FIELDS = ['username', 'displayName', 'email'] as const

/** Names or emails the server refused for control characters (line breaks, tabs), per field. */
export function controlCharacterErrors(error: unknown): UserFieldErrors | undefined {
  if (!(error instanceof ApiError)) return undefined
  const errors: UserFieldErrors = {}
  for (const detail of error.envelope?.error.details ?? []) {
    const field = NAME_FIELDS.find((name) => name === detail.loc.at(-1))
    if (field && detail.type === USERS_ERROR_CODES.controlCharacters) errors[field] = USERS_TEXT.controlCharacters
  }
  return Object.keys(errors).length > 0 ? errors : undefined
}

/**
 * Field errors for a failed create or reset, or `undefined` when the error belongs above the form.
 * The messages are the server's, which are written for users.
 */
export function passwordFieldErrors(error: unknown): PasswordFieldErrors | undefined {
  const message = errorMessage(error)
  switch (errorCode(error)) {
    case USERS_ERROR_CODES.emailRequired:
      return { email: message }
    case USERS_ERROR_CODES.linkUnavailable:
      return { delivery: message }
    case USERS_ERROR_CODES.passwordPolicy:
      return { password: message }
    default:
      return undefined
  }
}

/** Moves focus to the first invalid control, so keyboard and screen-reader users land on the error. */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  form?.querySelector<HTMLElement>('[aria-invalid="true"], fieldset[aria-describedby] input:checked')?.focus()
}

/**
 * A failed edit or delete, with the refusals about one's own account and the last super admin
 * explained in plain words; other errors keep the server's message. The reference is kept.
 */
export function userChangeFailure(error: unknown, change: 'edit' | 'delete'): Failure {
  const failure = failureOf(error)
  switch (errorCode(error)) {
    case USERS_ERROR_CODES.userIsSelf:
      return { ...failure, message: change === 'edit' ? USERS_TEXT.errors.selfEdit : USERS_TEXT.errors.selfDelete }
    case USERS_ERROR_CODES.lastSuperAdmin:
      return { ...failure, message: USERS_TEXT.errors.lastSuperAdmin }
    default:
      return failure
  }
}
