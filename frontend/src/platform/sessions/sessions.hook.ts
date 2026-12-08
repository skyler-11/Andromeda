import { useQuery, type QueryKey } from '@tanstack/react-query'
import { useCallback } from 'react'

import { remoteState, type RemoteState } from '@/platform/api/query'

import type { SessionInfo } from './sessions.api'

export const SESSIONS_KEY = ['sessions'] as const

export type SessionListState = RemoteState<SessionInfo[]>

/**
 * A session list under `key` (inside SESSIONS_KEY), reloaded on demand, e.g. after signing one
 * out. The rows stay visible while it reloads, so they do not jump after an action.
 */
export function useSessionList(key: QueryKey, load: (signal: AbortSignal) => Promise<SessionInfo[]>) {
  const query = useQuery({ queryKey: [...SESSIONS_KEY, ...key], queryFn: ({ signal }) => load(signal) })
  const { refetch } = query
  const reload = useCallback(() => void refetch(), [refetch])
  return { state: remoteState(query), reload }
}
