import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '@/platform/api/client'
import { useAuth, useCurrentUser } from '@/platform/auth/auth.hook'

import * as usersApi from './users.api'
import type { CreateUserRequest, ManagedUserPage, ResetPasswordRequest, SavedUser, UpdateUserRequest } from './users.api'

type ListState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: ManagedUserPage }

export function useUsers() {
  const actor = useCurrentUser()
  const { refreshUser } = useAuth()
  const [query, setQuery] = useState({ page: 1, search: '', revision: 0 })
  const [list, setList] = useState<ListState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    usersApi
      .listUsers(query.page, query.search, controller.signal)
      .then((data) => {
        if (active) setList({ status: 'ready', data })
      })
      .catch((error: unknown) => {
        if (!active) return
        setList({ status: 'error', error })
        if (error instanceof ApiError && error.errorCode === 'FORBIDDEN') void refreshUser()
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [query, refreshUser])

  const reload = useCallback(() => {
    setList({ status: 'loading' })
    setQuery((current) => ({ ...current, revision: current.revision + 1 }))
  }, [])

  function search(value: string) {
    setList({ status: 'loading' })
    setQuery((current) => ({ page: 1, search: value.trim(), revision: current.revision + 1 }))
  }

  function goToPage(page: number) {
    setList({ status: 'loading' })
    setQuery((current) => ({ ...current, page, revision: current.revision + 1 }))
  }

  async function mutate(action: () => Promise<SavedUser>): Promise<SavedUser> {
    try {
      const result = await action()
      if (result.user.id === actor.id) await refreshUser()
      reload()
      return result
    } catch (error) {
      if (error instanceof ApiError && error.errorCode === 'FORBIDDEN') await refreshUser()
      throw error
    }
  }

  return {
    list,
    reload,
    search,
    goToPage,
    create: (body: CreateUserRequest) => mutate(() => usersApi.createUser(body)),
    update: (userId: number, body: UpdateUserRequest) => mutate(() => usersApi.updateUser(userId, body)),
    unlock: (userId: number) => mutate(() => usersApi.unlockUser(userId)),
    resetPassword: (userId: number, body: ResetPasswordRequest) => mutate(() => usersApi.resetPassword(userId, body)),
  }
}
