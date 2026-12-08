import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'

import { remoteState } from '@/platform/api/query'

import * as emailApi from './email.api'
import type { OutboxStatus } from './email.api'

export const OUTBOX_KEY = ['email', 'outbox'] as const

/** Outbox list with a status filter, plus the test-send and retry actions that refresh it. */
export function useOutbox() {
  const queryClient = useQueryClient()
  const [query, setQuery] = useState<{ page: number; status: OutboxStatus | undefined }>({ page: 1, status: undefined })

  const listQuery = useQuery({
    queryKey: [...OUTBOX_KEY, query],
    queryFn: ({ signal }) => emailApi.listOutbox(query.page, query.status, signal),
    placeholderData: keepPreviousData,
  })

  const { refetch } = listQuery
  const reload = useCallback(() => void refetch(), [refetch])
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: OUTBOX_KEY })
  const sendTest = useMutation({ mutationFn: (to: string) => emailApi.sendTestEmail(to), onSuccess })
  const retry = useMutation({ mutationFn: (emailId: number) => emailApi.retryEmail(emailId), onSuccess })

  return {
    list: remoteState(listQuery),
    updating: listQuery.isFetching && listQuery.data !== undefined,
    status: query.status,
    reload,
    filterStatus: useCallback((status: OutboxStatus | undefined) => setQuery({ page: 1, status }), []),
    goToPage: useCallback((page: number) => setQuery((current) => ({ ...current, page })), []),
    sendTest: sendTest.mutateAsync,
    retry: retry.mutateAsync,
  }
}
