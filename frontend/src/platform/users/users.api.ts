import { api, unwrap } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type ManagedUser = components['schemas']['ManagedUser']
export type ManagedUserPage = components['schemas']['ManagedUserPage']
export type CreateUserRequest = components['schemas']['CreateUserRequest']
export type UpdateUserRequest = components['schemas']['UpdateManagedUserRequest']

export function listUsers(page: number, search: string, signal: AbortSignal): Promise<ManagedUserPage> {
  return unwrap(
    api.GET('/api/v1/admin/users', {
      params: { query: { page, pageSize: 25, search: search || undefined } },
      signal,
    }),
  )
}

export function createUser(body: CreateUserRequest): Promise<ManagedUser> {
  return unwrap(api.POST('/api/v1/admin/users', { body }))
}

export function updateUser(userId: number, body: UpdateUserRequest): Promise<ManagedUser> {
  return unwrap(api.PATCH('/api/v1/admin/users/{user_id}', { params: { path: { user_id: userId } }, body }))
}

export function unlockUser(userId: number): Promise<ManagedUser> {
  return unwrap(api.POST('/api/v1/admin/users/{user_id}/unlock', { params: { path: { user_id: userId } } }))
}

export function resetPassword(userId: number, temporaryPassword: string): Promise<ManagedUser> {
  return unwrap(
    api.POST('/api/v1/admin/users/{user_id}/reset-password', {
      params: { path: { user_id: userId } },
      body: { temporaryPassword },
    }),
  )
}
