import { api, unwrap, unwrapWithMessage } from '@/platform/api/client'
import type { components, paths } from '@/platform/api/schema.gen'
import type { Role } from '@/platform/auth/auth.api'

export type ManagedUser = components['schemas']['ManagedUser']
export type ManagedUserPage = components['schemas']['ManagedUserPage']
export type CreateUserRequest = components['schemas']['CreateUserRequest']
export type UpdateUserRequest = components['schemas']['UpdateManagedUserRequest']
export type ResetPasswordRequest = components['schemas']['ResetPasswordRequest']
export type UserStatus = components['schemas']['UserStatus']
export type UserSort = components['schemas']['UserSort']
export type SortOrder = 'asc' | 'desc'
export type DeleteOutcome = components['schemas']['DeletedUser']['outcome']
export type BulkAction = components['schemas']['BulkUserRequest']['action']
export type BulkResult = components['schemas']['BulkUserResponse']
type ExportQuery = NonNullable<paths['/api/v1/admin/users/export']['get']['parameters']['query']>
export type UserExportFormat = NonNullable<ExportQuery['format']>

export const USER_STATUSES: readonly UserStatus[] = ['active', 'inactive', 'locked']
export const USER_SORTS: readonly UserSort[] = ['username', 'displayName', 'role', 'lastLoginAt', 'createdAt']
export const USER_PAGE_SIZE = 25
/** The server refuses larger exports with 400 USERS_EXPORT_TOO_LARGE. */
export const USER_EXPORT_LIMIT = 10000

/** The list's filters, sort and page; `role` is honoured only for super admins (see the contract). */
export type UserListQuery = {
  search: string
  role?: Role
  status?: UserStatus
  sort: UserSort
  order: SortOrder
  page: number
}

type FilterQuery = Omit<UserListQuery, 'page'>

/** Filters and sort as the API's query parameters; empty values are left out. */
function filterParams({ search, role, status, sort, order }: FilterQuery) {
  return { search: search || undefined, role, status, sort, order }
}

/** A changed account and the server's message, which differs when a link was emailed. */
export type SavedUser = { user: ManagedUser; message: string }

async function saved(call: Parameters<typeof unwrapWithMessage<ManagedUser>>[0]): Promise<SavedUser> {
  const { data, message } = await unwrapWithMessage(call)
  return { user: data, message }
}

export function listUsers({ page, ...filters }: UserListQuery, signal: AbortSignal): Promise<ManagedUserPage> {
  return unwrap(
    api.GET('/api/v1/admin/users', {
      params: { query: { page, pageSize: USER_PAGE_SIZE, ...filterParams(filters) } },
      signal,
    }),
  )
}

const EXPORT_PATH = '/api/v1/admin/users/export'

/** Address of an account export with the list's filters and sort (a file, not an envelope), for a plain link. */
export function userExportUrl(format: UserExportFormat, filters: FilterQuery): string {
  const query = new URLSearchParams({ format })
  for (const [name, value] of Object.entries(filterParams(filters))) {
    if (value) query.set(name, value)
  }
  return `${EXPORT_PATH}?${query}`
}

/** Removes an account that never signed in; anonymises one with history. */
export async function deleteUser(userId: number): Promise<DeleteOutcome> {
  const { outcome } = await unwrap(api.DELETE('/api/v1/admin/users/{user_id}', { params: { path: { user_id: userId } } }))
  return outcome
}

/** One action on up to 100 accounts; refusals are reported per account, not as an error. */
export function bulkUpdateUsers(action: BulkAction, userIds: number[]): Promise<BulkResult> {
  return unwrap(api.POST('/api/v1/admin/users/bulk', { body: { action, userIds } }))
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