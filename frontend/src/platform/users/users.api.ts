import { api, unwrap, unwrapWithMessage } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type ManagedUser = components['schemas']['ManagedUser']
export type ManagedUserPage = components['schemas']['ManagedUserPage']
export type CreateUserRequest = components['schemas']['CreateUserRequest']
export type UpdateUserRequest = components['schemas']['UpdateManagedUserRequest']
export type ResetPasswordRequest = components['schemas']['ResetPasswordRequest']

/** A changed account and the server's message, which differs when a link was emailed. */
export type SavedUser = { user: ManagedUser; message: string }

async function saved(call: Parameters<typeof unwrapWithMessage<ManagedUser>>[0]): Promise<SavedUser> {
  const { data, message } = await unwrapWithMessage(call)
  return { user: data, message }
}

export function listUsers(page: number, search: string, signal: AbortSignal): Promise<ManagedUserPage> {
  return unwrap(
    api.GET('/api/v1/admin/users', {
      params: { query: { page, pageSize: 25, search: search || undefined } },
      signal,
    }),
  )
}

/** Exactly one of `temporaryPassword` and `sendSetupLink: true`. */
export function createUser(body: CreateUserRequest): Promise<SavedUser> {
  return saved(api.POST('/api/v1/admin/users', { body }))
}

export function updateUser(userId: number, body: UpdateUserRequest): Promise<SavedUser> {
  return saved(api.PATCH('/api/v1/admin/users/{user_id}', { params: { path: { user_id: userId } }, body }))
}

export function unlockUser(userId: number): Promise<SavedUser> {
  return saved(api.POST('/api/v1/admin/users/{user_id}/unlock', { params: { path: { user_id: userId } } }))
}

/** Exactly one of `temporaryPassword` and `sendLink: true`; a link keeps the old password until used. */
export function resetPassword(userId: number, body: ResetPasswordRequest): Promise<SavedUser> {
  return saved(
    api.POST('/api/v1/admin/users/{user_id}/reset-password', { params: { path: { user_id: userId } }, body }),
  )
}