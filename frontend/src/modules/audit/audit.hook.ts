import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'

import { ApiError } from '@/platform/api/client'
import { remoteState } from '@/platform/api/query'

import * as auditApi from './audit.api'
import type { AuditOutcome, AuditQuery } from './audit.api'
import { startOfDayIso, startOfNextDayIso } from './audit.dates'
import { AUDIT_ERROR_CODES } from './audit.messages'

/** Filter values as entered; dates are native date-input values (`YYYY-MM-DD`). */
export type AuditFilters = { action: string; outcome: '' | AuditOutcome; actor: string; from: string; to: string }

export const EMPTY_FILTERS: AuditFilters = { action: '', outcome: '', actor: '', from: '', to: '' }

export const AUDIT_KEY = ['audit'] as const

export function toAuditQuery(filters: AuditFilters, page: number): AuditQuery {
  return {
    page,
    action: filters.action || undefined,
    outcome: filters.outcome || undefined,
    actor: filters.actor.trim() || undefined,
    since: startOfDayIso(filters.from),
    until: startOfNextDayIso(filters.to),
  }
}

/** Audit events for the current filters and page; filter changes return to page 1. */
export function useAuditLog() {
  const [query, setQuery] = useState({ filters: EMPTY_FILTERS, page: 1 })

  const eventsQuery = useQuery({
    queryKey: [...AUDIT_KEY, 'events', query],
    queryFn: ({ signal }) => auditApi.listAuditEvents(toAuditQuery(query.filters, query.page), signal),
    placeholderData: keepPreviousData,
  })
  // On failure the action filter offers only "All actions"; the event list reports the error.
  const actionsQuery = useQuery({
    queryKey: [...AUDIT_KEY, 'actions'],
    queryFn: ({ signal }) => auditApi.listAuditActions(signal),
    staleTime: 5 * 60_000,
  })

  const setFilters = useCallback(
    (patch: Partial<AuditFilters>) => setQuery((current) => ({ filters: { ...current.filters, ...patch }, page: 1 })),
    [],
  )
  const clearFilters = useCallback(() => setQuery({ filters: EMPTY_FILTERS, page: 1 }), [])
  const goToPage = useCallback((page: number) => setQuery((current) => ({ ...current, page })), [])
  const { refetch } = eventsQuery
  const reload = useCallback(() => void refetch(), [refetch])

  const list = remoteState(eventsQuery)
  const rangeInvalid =
    list.status === 'error' && list.error instanceof ApiError && list.error.errorCode === AUDIT_ERROR_CODES.invalidRange

  return {
    filters: query.filters,
    list,
    updating: eventsQuery.isFetching && eventsQuery.data !== undefined,
    actions: actionsQuery.data ?? [],
    rangeInvalid,
    setFilters,
    clearFilters,
    goToPage,
    reload,
  }
}

/** How many events a purge before `before` would delete (System health → Retention). */
export function useAuditCountBefore(before: string) {
  const query = useQuery({
    queryKey: [...AUDIT_KEY, 'count-before', before],
    queryFn: ({ signal }) => auditApi.countAuditEventsBefore(before, signal),
  })
  return remoteState(query)
}

/** Purge events before a cut-off, then re-read every audit query (the list now has an `audit.purged` event). */
export function useAuditPurge() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ before, confirm }: { before: string; confirm: string }) => auditApi.purgeAuditEvents(before, confirm),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: AUDIT_KEY }),
  })
}
