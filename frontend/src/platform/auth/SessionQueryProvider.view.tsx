import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'

import { createAppQueryClient, isForbidden } from '@/platform/api/query'

import { useAuth } from './auth.hook'

/**
 * Server-state cache for the signed-in user. Each user (and the signed-out state) gets a fresh
 * QueryClient, so after sign-out or a change of user no cached data from the previous account can
 * render, even for a moment. A 403 FORBIDDEN refreshes the user, whose role may have changed.
 */
export function SessionQueryProvider({ children }: { children: ReactNode }) {
  const { state, refreshUser } = useAuth()
  const userId = state.status === 'signedIn' ? state.user.id : null
  const [cache, setCache] = useState(() => ({ userId, client: createAppQueryClient() }))
  // A different user: swap the cache during render, so nothing renders from the old one.
  if (cache.userId !== userId) setCache({ userId, client: createAppQueryClient() })
  const { client } = cache

  useEffect(() => () => client.clear(), [client])

  useEffect(() => {
    const onError = (event: { type: string; action?: { type: string; error?: unknown } }) => {
      if (event.type === 'updated' && event.action?.type === 'error' && isForbidden(event.action.error)) void refreshUser()
    }
    const unsubscribeQueries = client.getQueryCache().subscribe(onError)
    const unsubscribeMutations = client.getMutationCache().subscribe(onError)
    return () => {
      unsubscribeQueries()
      unsubscribeMutations()
    }
  }, [client, refreshUser])

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
