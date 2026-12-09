import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

import { remoteState } from '@/platform/api/query'
import { useAuth, useCurrentUser } from '@/platform/auth/auth.hook'

import * as usersApi from './users.api'
import type {
  BulkAction,
  CreateUserRequest,
  ResetPasswordRequest,
  SavedUser,
  UpdateUserRequest,
  UserListQuery,
} from './users.api'
import { readUserParams, writeUserParams } from './users.params'

export const USERS_KEY = ['users'] as const

/**
 * Filters, sort and page of the user list, kept in the address bar so reload and Back keep them.
 * Any change but paging returns to page 1.
 */
export function useUserListParams() {
  const canFilterRole = useCurrentUser().role === 'SUPER_ADMIN'
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => readUserParams(params, canFilterRole), [params, canFilterRole])

  const change = useCallback(
    (patch: Partial<UserListQuery>) =>
      setParams((current) => writeUserParams({ ...readUserParams(current, canFilterRole), page: 1, ...patch })),
    [setParams, canFilterRole],
  )

  return {
    query,
    canFilterRole,
    change,
    clearFilters: useCallback(() => change({ search: '', role: undefined, status: undefined }), [change]),
    goToPage: useCallback((page: number) => change({ page }), [change]),
  }
}

/** One page of the user list for `query`; the previous page stays shown while the next loads. */
export function useUsers(query: UserListQuery) {
  const actor = useCurrentUser()
  const { refreshUser } = useAuth()
  const queryClient = useQueryClient()

  const listQuery = useQuery({
    queryKey: [...USERS_KEY, 'list', query],
    queryFn: ({ signal }) => usersApi.listUsers(query, signal),
    placeholderData: keepPreviousData,
  })

  const { refetch } = listQuery
  const reload = useCallback(() => void refetch(), [refetch])
  const refreshLists = () => queryClient.invalidateQueries({ queryKey: USERS_KEY })

  // After any change: refresh our own identity if we changed ourselves, then every user list.
  const onSuccess = async (result: SavedUser) => {
    if (result.user.id === actor.id) await refreshUser()
    await refreshLists()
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
  const remove = useMutation({ mutationFn: (userId: number) => usersApi.deleteUser(userId), onSuccess: refreshLists })
  // Refreshed even when some accounts failed: the others have changed.
  const bulk = useMutation({
    mutationFn: ({ action, userIds }: { action: BulkAction; userIds: number[] }) => usersApi.bulkUpdateUsers(action, userIds),
    onSuccess: refreshLists,
  })

  return {
    list: remoteState(listQuery),
    /** True while another page or a refresh loads behind the rows already shown. */
    updating: listQuery.isFetching && listQuery.data !== undefined,
    reload,
    create: create.mutateAsync,
    update: (userId: number, body: UpdateUserRequest) => update.mutateAsync({ userId, body }),
    unlock: unlock.mutateAsync,
    resetPassword: (userId: number, body: ResetPasswordRequest) => reset.mutateAsync({ userId, body }),
    remove: remove.mutateAsync,
    bulk: (action: BulkAction, userIds: number[]) => bulk.mutateAsync({ action, userIds }),
  }
}
