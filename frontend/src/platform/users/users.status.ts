import { API_TEXT } from '@/platform/api/api.messages'

import type { BulkAction, BulkResult, ManagedUser } from './users.api'
import { USERS_TEXT } from './users.messages'

const TEXT = USERS_TEXT.bulk

/** Locked by an administrator-only lock, or by a per-network lock that has not yet expired. */
export function isLocked(user: ManagedUser, now = Date.now()): boolean {
  return user.requiresUnlock || (user.lockedUntil !== null && new Date(user.lockedUntil).getTime() > now)
}

/** "3 deactivated, 1 failed." For deletions, how many were removed and how many anonymised. */
export function bulkSummary(action: BulkAction, result: BulkResult): string {
  const parts: string[] = []
  if (action === 'delete') {
    const removed = result.results.filter((item) => item.outcome === 'deleted').length
    const anonymised = result.results.filter((item) => item.outcome === 'anonymised').length
    if (removed > 0) parts.push(TEXT.removed(removed))
    if (anonymised > 0) parts.push(TEXT.anonymised(anonymised))
    if (parts.length === 0) parts.push(TEXT.done.delete(0))
  } else {
    parts.push(TEXT.done[action](result.succeeded))
  }
  if (result.failed > 0) parts.push(TEXT.failed(result.failed))
  return TEXT.summary(parts)
}

export type BulkFailure = { userId: number; username: string; message: string }

/** Each refused account with its name (from the selection) and the server's reason. */
export function bulkFailures(result: BulkResult, users: ReadonlyMap<number, ManagedUser>): BulkFailure[] {
  return result.results
    .filter((item) => !item.ok)
    .map((item) => ({
      userId: item.userId,
      username: users.get(item.userId)?.username ?? TEXT.unknownUser(item.userId),
      message: item.message ?? API_TEXT.generic,
    }))
}
