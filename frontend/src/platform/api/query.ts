import { QueryClient, type UseQueryResult } from '@tanstack/react-query'

import { ApiError } from './client'

/**
 * Server-state defaults for the whole app.
 * - HTTP errors are never retried: 4xx will not change by asking again, 401 is already handled by
 *   the client (one refresh, then sign-out), and 502/503/504 drive the reconnecting banner and
 *   the maintenance page. Only a network failure is retried, once.
 * - Mutations are never retried.
 * - Focus refetching is off; data refreshes on mount, after mutations and with Refresh buttons.
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => !(error instanceof ApiError) && failureCount < 1,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  })
}

/** A 403 FORBIDDEN: the cached role is stale, so identity should be refreshed. */
export function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.errorCode === 'FORBIDDEN'
}

/** Loading, error or ready: the shape every list and panel renders from. */
export type RemoteState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: T; updatedAt: Date }

/** A query's result as RemoteState. Placeholder data (the previous page) counts as ready. */
export function remoteState<T>(query: UseQueryResult<T>): RemoteState<T> {
  if (query.isError) return { status: 'error', error: query.error }
  if (query.data === undefined) return { status: 'loading' }
  return { status: 'ready', data: query.data, updatedAt: new Date(query.dataUpdatedAt || Date.now()) }
}
