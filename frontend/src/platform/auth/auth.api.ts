import { api, expectMessage, expectOk, unwrap } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type CurrentUser = components['schemas']['CurrentUser']
export type Role = components['schemas']['Role']
export type PasswordLinkAccount = components['schemas']['PasswordLinkInfo']

export function fetchCurrentUser(signal?: AbortSignal): Promise<CurrentUser> {
  return unwrap(api.GET('/api/v1/auth/me', { signal }))
}

export function signIn(username: string, password: string): Promise<CurrentUser> {
  return unwrap(api.POST('/api/v1/auth/login', { body: { username, password } }))
}

export function signOut(): Promise<void> {
  return expectOk(api.POST('/api/v1/auth/logout'))
}

export function changePassword(currentPassword: string, newPassword: string): Promise<CurrentUser> {
  return unwrap(api.POST('/api/v1/auth/password', { body: { currentPassword, newPassword } }))
}

// One-time set-password links. The token travels only in POST bodies (never in a URL), and these
// public endpoints take no session and no CSRF header.

export function inspectPasswordLink(token: string, signal?: AbortSignal): Promise<PasswordLinkAccount> {
  return unwrap(api.POST('/api/v1/auth/password-link/inspect', { body: { token }, signal }))
}

/** Sets the password and spends the link; resolves to the server's confirmation message. */
export function completePasswordLink(token: string, newPassword: string): Promise<string> {
  return expectMessage(api.POST('/api/v1/auth/password-link/complete', { body: { token, newPassword } }))
}