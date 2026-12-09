import { keepPreviousData, useQuery, type QueryKey } from '@tanstack/react-query'
import { useCallback } from 'react'

import { remoteState } from '@/platform/api/query'

import { fetchLogs, type LogFilters } from './system.api'

export const SYSTEM_KEY = ['system'] as const
export const SYSTEM_STATUS_KEY = [...SYSTEM_KEY, 'status'] as const
export const BACKUPS_KEY = [...SYSTEM_KEY, 'backups'] as const
export const LOGS_KEY = [...SYSTEM_KEY, 'logs'] as const

/** How often the Logs tab re-reads the log while auto-refresh is on (and the tab is open). */
export const LOGS_AUTO_REFRESH_MS = 10_000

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

/** The log tail for the current filters; the previous lines stay while new filters load. */
export function useLogs(filters: LogFilters, autoRefresh: boolean) {
  const query = useQuery({
    queryKey: [...LOGS_KEY, filters],
    queryFn: ({ signal }) => fetchLogs(filters, signal),
    placeholderData: keepPreviousData,
    refetchInterval: autoRefresh ? LOGS_AUTO_REFRESH_MS : false,
  })
  const { refetch } = query
  const reload = useCallback(() => void refetch(), [refetch])
  return { state: remoteState(query), reload, refreshing: query.isFetching && query.data !== undefined }
}
