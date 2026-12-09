import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

import type { Role } from '@/platform/auth/auth.api'
import { useCurrentUser } from '@/platform/auth/auth.hook'
import { errorCode } from '@/platform/auth/form'
import { hasRole } from '@/platform/auth/roles'
import { remoteState } from '@/platform/api/query'
import { DASHBOARD_KEY } from '@/platform/dashboard/dashboard.hook'

import * as requestsApi from './requests.api'
import {
  REQUEST_LIMITS,
  REQUEST_STATUSES,
  type NewRequest,
  type RequestListQuery,
  type RequestScope,
  type RequestStatus,
  type SavedRequest,
} from './requests.api'
import { REQUESTS_ERROR_CODES } from './requests.messages'

export const REQUESTS_KEY = ['requests'] as const
const LISTS_KEY = [...REQUESTS_KEY, 'list'] as const
const detailKey = (requestId: number) => [...REQUESTS_KEY, 'detail', requestId] as const

/** Mirrors `REVIEWER_ROLE` in the backend service. Hides UI only; the server decides. */
const REVIEWER_ROLE: Role = 'ADMIN'

export function useIsReviewer(): boolean {
  return hasRole(useCurrentUser().role, REVIEWER_ROLE)
}

// --- List state in the address bar, so links such as the dashboard cards open the right view ---

const DEFAULT_QUERY: RequestListQuery = { scope: 'mine', status: undefined, search: '', page: 1 }

function asStatus(value: string | null): RequestStatus | undefined {
  return REQUEST_STATUSES.find((status) => status === value)
}

/** The list query from `?scope=&status=&search=&page=`. Unknown values fall back to defaults. */
export function readListParams(params: URLSearchParams, reviewer: boolean): RequestListQuery {
  const scope: RequestScope = reviewer && params.get('scope') === 'all' ? 'all' : 'mine'
  const page = Number(params.get('page'))
  return {
    scope,
    status: asStatus(params.get('status')),
    // Search is offered on the review list only; a stray `search` on "mine" is ignored.
    search: scope === 'all' ? (params.get('search') ?? '').trim().slice(0, REQUEST_LIMITS.search) : '',
    page: Number.isInteger(page) && page >= 1 ? Math.min(page, REQUEST_LIMITS.maxPage) : 1,
  }
}

/** Only values that differ from the defaults, so the plain list keeps a plain `/requests` address. */
function writeListParams(query: RequestListQuery): URLSearchParams {
  const params = new URLSearchParams()
  if (query.scope !== DEFAULT_QUERY.scope) params.set('scope', query.scope)
  if (query.status) params.set('status', query.status)
  if (query.search) params.set('search', query.search)
  if (query.page !== DEFAULT_QUERY.page) params.set('page', String(query.page))
  return params
}

/** Tab, filters and page of the list page. Any change but paging returns to page 1. */
export function useRequestListParams() {
  const reviewer = useIsReviewer()
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => readListParams(params, reviewer), [params, reviewer])

  const change = useCallback(
    (patch: Partial<RequestListQuery>, replace = false) =>
      setParams((current) => writeListParams({ ...readListParams(current, reviewer), page: 1, ...patch }), { replace }),
    [setParams, reviewer],
  )

  return {
    query,
    reviewer,
    // A new tab starts unfiltered.
    showTab: useCallback((scope: RequestScope) => change({ ...DEFAULT_QUERY, scope }), [change]),
    filterStatus: useCallback((status: RequestStatus | undefined) => change({ status }), [change]),
    // Replaces the history entry: typing should not leave one entry per pause.
    search: useCallback((search: string) => change({ search }, true), [change]),
    goToPage: useCallback((page: number) => change({ page }), [change]),
  }
}

// --- Server data ---

/** After a change: every list and the home page's counts are stale. */
function invalidateLists(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: LISTS_KEY }),
    queryClient.invalidateQueries({ queryKey: DASHBOARD_KEY }),
  ])
}

/** One page of requests; the previous page stays shown while the next loads. */
export function useRequestList(query: RequestListQuery) {
  const listQuery = useQuery({
    queryKey: [...LISTS_KEY, query],
    queryFn: ({ signal }) => requestsApi.listRequests(query, signal),
    placeholderData: keepPreviousData,
  })
  const { refetch } = listQuery
  return {
    list: remoteState(listQuery),
    /** True while another page or a refresh loads behind the rows already shown. */
    updating: listQuery.isFetching && listQuery.data !== undefined,
    reload: useCallback(() => void refetch(), [refetch]),
  }
}

export function useCreateRequest() {
  const queryClient = useQueryClient()
  const create = useMutation({
    mutationFn: (body: NewRequest) => requestsApi.createRequest(body),
    onSuccess: ({ request }) => {
      queryClient.setQueryData(detailKey(request.id), request)
      return invalidateLists(queryClient)
    },
  })
  return create.mutateAsync
}

// These answers mean the request changed (or vanished) since it was loaded.
const STALE_CODES = new Set<string>([
  REQUESTS_ERROR_CODES.notFound,
  REQUESTS_ERROR_CODES.notPending,
  REQUESTS_ERROR_CODES.ownDecision,
])

/** The request changed (or vanished) since it was loaded, so an action on it no longer applies. */
export function isStaleRequestError(error: unknown): boolean {
  const code = errorCode(error)
  return code !== undefined && STALE_CODES.has(code)
}

/** One request and the actions on it. Each action refreshes the request and the lists. */
export function useRequest(requestId: number) {
  const queryClient = useQueryClient()
  const detailQuery = useQuery({
    queryKey: detailKey(requestId),
    queryFn: ({ signal }) => requestsApi.getRequest(requestId, signal),
  })

  const onSuccess = ({ request }: SavedRequest) => {
    queryClient.setQueryData(detailKey(requestId), request)
    return invalidateLists(queryClient)
  }
  const onError = (error: unknown) => {
    if (isStaleRequestError(error)) void queryClient.invalidateQueries({ queryKey: REQUESTS_KEY })
  }

  const cancel = useMutation({ mutationFn: () => requestsApi.cancelRequest(requestId), onSuccess, onError })
  const approve = useMutation({ mutationFn: (note: string | null) => requestsApi.approveRequest(requestId, note), onSuccess, onError })
  const reject = useMutation({ mutationFn: (note: string) => requestsApi.rejectRequest(requestId, note), onSuccess, onError })

  const { refetch } = detailQuery
  return {
    state: remoteState(detailQuery),
    reload: useCallback(() => void refetch(), [refetch]),
    cancel: cancel.mutateAsync,
    approve: approve.mutateAsync,
    reject: reject.mutateAsync,
  }
}
