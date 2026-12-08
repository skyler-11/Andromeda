import { api, expectOk, unwrap } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type CurrentUser = components['schemas']['CurrentUser']
export type Role = components['schemas']['Role']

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
