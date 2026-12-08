import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '@/platform/api/client'
import { useAuth } from '@/platform/auth/auth.hook'

import * as emailApi from './email.api'
import type { OutboxPage, OutboxStatus } from './email.api'

type ListState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: OutboxPage }

/** Outbox list with a status filter, plus the test-send and retry actions that refresh it. */
export function useOutbox() {
  const { refreshUser } = useAuth()
  const [query, setQuery] = useState<{ page: number; status: OutboxStatus | undefined; revision: number }>({
    page: 1,
    status: undefined,
    revision: 0,
  })
  const [list, setList] = useState<ListState>({ status: 'loading' })

  const onForbidden = useCallback(
    (error: unknown) => {
      // A stale role: refresh identity so the 403 page and navigation update.
      if (error instanceof ApiError && error.errorCode === 'FORBIDDEN') void refreshUser()
    },
    [refreshUser],
  )

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    emailApi
      .listOutbox(query.page, query.status, controller.signal)
      .then((data) => {
        if (active) setList({ status: 'ready', data })
      })
      .catch((error: unknown) => {
        if (!active) return
        setList({ status: 'error', error })
        onForbidden(error)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [query, onForbidden])

  const reload = useCallback(() => {
    setList({ status: 'loading' })
    setQuery((current) => ({ ...current, revision: current.revision + 1 }))
  }, [])

  const filterStatus = useCallback((status: OutboxStatus | undefined) => {
    setList({ status: 'loading' })
    setQuery((current) => ({ page: 1, status, revision: current.revision + 1 }))
  }, [])

  const goToPage = useCallback((page: number) => {
    setList({ status: 'loading' })
    setQuery((current) => ({ ...current, page, revision: current.revision + 1 }))
  }, [])

  async function act<T>(action: () => Promise<T>): Promise<T> {
    try {
      const result = await action()
      reload()
      return result
    } catch (error) {
      onForbidden(error)
      throw error
    }
  }

  return {
    list,
    status: query.status,
    reload,
    filterStatus,
    goToPage,
    sendTest: (to: string) => act(() => emailApi.sendTestEmail(to)),
    retry: (emailId: number) => act(() => emailApi.retryEmail(emailId)),
  }
}
