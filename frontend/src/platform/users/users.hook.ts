import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'

import { remoteState } from '@/platform/api/query'
import { useAuth, useCurrentUser } from '@/platform/auth/auth.hook'

import * as usersApi from './users.api'
import type { CreateUserRequest, ResetPasswordRequest, SavedUser, UpdateUserRequest } from './users.api'

export const USERS_KEY = ['users'] as const

/** One page of the user list for the current search; the previous page stays shown while the next loads. */
export function useUsers() {
  const actor = useCurrentUser()
  const { refreshUser } = useAuth()
  const queryClient = useQueryClient()
  const [query, setQuery] = useState({ page: 1, search: '' })

  const listQuery = useQuery({
    queryKey: [...USERS_KEY, 'list', query],
    queryFn: ({ signal }) => usersApi.listUsers(query.page, query.search, signal),
    placeholderData: keepPreviousData,
  })

  const { refetch } = listQuery
  const reload = useCallback(() => void refetch(), [refetch])

  // After any change: refresh our own identity if we changed ourselves, then every user list.
  const onSuccess = async (result: SavedUser) => {
    if (result.user.id === actor.id) await refreshUser()
    await queryClient.invalidateQueries({ queryKey: USERS_KEY })
  }

  const create = useMutation({ mutationFn: (body: CreateUserRequest) => usersApi.createUser(body), onSuccess })
  const update = useMutation({
    mutationFn: ({ userId, body }: { userId: number; body: UpdateUserRequest }) => usersApi.updateUser(userId, body),
    onSuccess,
  })
  const unlock = useMutation({ mutationFn: (userId: number) => usersApi.unlockUser(userId), onSuccess })
  const reset = useMutation({
    mutationFn: ({ userId, body }: { userId: number; body: ResetPasswordRequest }) => usersApi.resetPassword(userId, body),
    onSuccess,
  })

  return {
    list: remoteState(listQuery),
    /** True while another page or a refresh loads behind the rows already shown. */
    updating: listQuery.isFetching && listQuery.data !== undefined,
    reload,
    search: (value: string) => setQuery({ page: 1, search: value.trim() }),
    goToPage: (page: number) => setQuery((current) => ({ ...current, page })),
    create: create.mutateAsync,
    update: (userId: number, body: UpdateUserRequest) => update.mutateAsync({ userId, body }),
    unlock: unlock.mutateAsync,
    resetPassword: (userId: number, body: ResetPasswordRequest) => reset.mutateAsync({ userId, body }),
  }
}
