import { useQuery, type QueryKey } from '@tanstack/react-query'
import { useCallback } from 'react'

import { remoteState } from '@/platform/api/query'

export const SYSTEM_KEY = ['system'] as const
export const SYSTEM_STATUS_KEY = [...SYSTEM_KEY, 'status'] as const
export const BACKUPS_KEY = [...SYSTEM_KEY, 'backups'] as const

/**
 * Loads `load` under `key` when the component mounts (each tab mounts only when opened) and on
 * `reload`. Cached data shows at once while a fresh copy loads; `refreshing` tells the toolbar.
 */
export function useRemote<T>(key: QueryKey, load: (signal: AbortSignal) => Promise<T>) {
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => load(signal) })
  const { refetch } = query
  const reload = useCallback(() => void refetch(), [refetch])
  return { state: remoteState(query), reload, refreshing: query.isFetching && query.data !== undefined }
}
