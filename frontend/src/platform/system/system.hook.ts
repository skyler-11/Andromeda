import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useCallback } from 'react'

import { remoteState } from '@/platform/api/query'

import {
  acknowledgeAlert,
  fetchAlerts,
  fetchLogs,
  fetchMetrics,
  runHealthChecks,
  type AlertStatusFilter,
  type LogFilters,
  type Metrics,
} from './system.api'

export const SYSTEM_KEY = ['system'] as const
export const SYSTEM_STATUS_KEY = [...SYSTEM_KEY, 'status'] as const
export const BACKUPS_KEY = [...SYSTEM_KEY, 'backups'] as const
export const LOGS_KEY = [...SYSTEM_KEY, 'logs'] as const
export const LOG_FILES_KEY = [...SYSTEM_KEY, 'log-files'] as const
export const METRICS_KEY = [...SYSTEM_KEY, 'metrics'] as const
export const ALERTS_KEY = [...SYSTEM_KEY, 'alerts'] as const

/** How often the Logs tab re-reads the log while auto-refresh is on (and the tab is open). */
export const LOGS_AUTO_REFRESH_MS = 10_000
/** How often the Logs tab polls when the live view is on but the stream cannot be used. */
export const LOGS_FALLBACK_POLL_MS = 5_000
/** How often open metrics are re-read; the monitor samples every 15 s by default. */
export const METRICS_POLL_MS = 15_000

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

/** The log tail for the current filters, re-read every `refreshMs` when given; the previous lines stay while new filters load. */
export function useLogs(filters: LogFilters, refreshMs: number | false) {
  const query = useQuery({
    queryKey: [...LOGS_KEY, filters],
    queryFn: ({ signal }) => fetchLogs(filters, signal),
    placeholderData: keepPreviousData,
    refetchInterval: refreshMs,
  })
  const { refetch } = query
  const reload = useCallback(() => void refetch(), [refetch])
  return { state: remoteState(query), reload, refreshing: query.isFetching && query.data !== undefined }
}

/**
 * Metrics, re-read every 15 s while the tab that shows them is open. TanStack Query skips interval
 * fetches while the page is hidden (`refetchIntervalInBackground` is off) and re-reads at once when
 * it becomes visible again, so a forgotten background tab costs the server nothing.
 */
export function useMetrics() {
  const query = useQuery({
    queryKey: METRICS_KEY,
    queryFn: ({ signal }) => fetchMetrics(signal),
    refetchInterval: METRICS_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  })
  const { refetch } = query
  const reload = useCallback(() => void refetch(), [refetch])
  return { state: remoteState(query), reload, refreshing: query.isFetching && query.data !== undefined }
}

/** "Check now": runs every dependency check and puts the results into the cached metrics. */
export function useHealthChecks() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: runHealthChecks,
    onSuccess: (dependencies) =>
      queryClient.setQueryData<Metrics>(METRICS_KEY, (current) => (current ? { ...current, dependencies } : current)),
  })
}

export function useAlerts(status: AlertStatusFilter, page: number) {
  const query = useQuery({
    queryKey: [...ALERTS_KEY, status, page],
    queryFn: ({ signal }) => fetchAlerts(status, page, signal),
    placeholderData: keepPreviousData,
  })
  const { refetch } = query
  const reload = useCallback(() => void refetch(), [refetch])
  return { state: remoteState(query), reload, refreshing: query.isFetching && query.data !== undefined }
}

/** Acknowledge an alert, then re-read the list and the overview's open-alert count. */
export function useAcknowledgeAlert() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: acknowledgeAlert,
    onSuccess: () => Promise.all([ALERTS_KEY, METRICS_KEY].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  })
}
