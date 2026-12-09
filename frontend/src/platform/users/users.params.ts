import type { Role } from '@/platform/auth/auth.api'

import { USER_SORTS, USER_STATUSES, type UserListQuery } from './users.api'

const ROLES: readonly Role[] = ['USER', 'ADMIN', 'SUPER_ADMIN']
const SEARCH_MAX = 100
// The API rejects pages beyond this; refining the search is the way to reach further results.
export const MAX_PAGE = 10000

export const DEFAULT_USER_QUERY: UserListQuery = { search: '', sort: 'username', order: 'asc', page: 1 }

const pick = <T extends string>(options: readonly T[], value: string | null): T | undefined =>
  options.find((option) => option === value)

/**
 * The list query from `?search=&role=&status=&sort=&order=&page=`; unknown values fall back to the
 * defaults. Only super admins filter by role: administrators manage `USER` accounts only.
 */
export function readUserParams(params: URLSearchParams, canFilterRole: boolean): UserListQuery {
  const page = Number(params.get('page'))
  return {
    search: (params.get('search') ?? '').trim().slice(0, SEARCH_MAX),
    role: canFilterRole ? pick(ROLES, params.get('role')) : undefined,
    status: pick(USER_STATUSES, params.get('status')),
    sort: pick(USER_SORTS, params.get('sort')) ?? DEFAULT_USER_QUERY.sort,
    order: params.get('order') === 'desc' ? 'desc' : 'asc',
    page: Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1,
  }
}

/** Only values that differ from the defaults, so the plain list keeps a plain `/admin/users` address. */
export function writeUserParams(query: UserListQuery): URLSearchParams {
  const params = new URLSearchParams()
  if (query.search) params.set('search', query.search)
  if (query.role) params.set('role', query.role)
  if (query.status) params.set('status', query.status)
  if (query.sort !== DEFAULT_USER_QUERY.sort) params.set('sort', query.sort)
  if (query.order !== DEFAULT_USER_QUERY.order) params.set('order', query.order)
  if (query.page !== DEFAULT_USER_QUERY.page) params.set('page', String(query.page))
  return params
}

export function hasFilters(query: UserListQuery): boolean {
  return Boolean(query.search || query.role || query.status)
}
