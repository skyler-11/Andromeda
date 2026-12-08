import type { Role } from './auth.api'

const ROLE_RANK: Record<Role, number> = { USER: 1, ADMIN: 2, SUPER_ADMIN: 3 }

/** Whether `role` is at least `minimum`. A UI convenience only: the server enforces access. */
export function hasRole(role: Role, minimum: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum]
}
