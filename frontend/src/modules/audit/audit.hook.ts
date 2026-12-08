import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '@/platform/api/client'
import { useAuth } from '@/platform/auth/auth.hook'

import * as auditApi from './audit.api'
import type { AuditEventPage, AuditOutcome, AuditQuery } from './audit.api'
import { startOfDayIso, startOfNextDayIso } from './audit.dates'
import { AUDIT_ERROR_CODES } from './audit.messages'

/** Filter values as entered; dates are native date-input values (`YYYY-MM-DD`). */
export type AuditFilters = { action: string; outcome: '' | AuditOutcome; actor: string; from: string; to: string }

export const EMPTY_FILTERS: AuditFilters = { action: '', outcome: '', actor: '', from: '', to: '' }

type ListState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: AuditEventPage }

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

function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.errorCode === 'FORBIDDEN'
}

/** Audit events for the current filters and page; filter changes return to page 1. */
export function useAuditLog() {
  const { refreshUser } = useAuth()
  const [query, setQuery] = useState({ filters: EMPTY_FILTERS, page: 1, revision: 0 })
  const [list, setList] = useState<ListState>({ status: 'loading' })
  const [actions, setActions] = useState<string[]>([])

  useEffect(() => {
    const controller = new AbortController()
    auditApi
      .listAuditActions(controller.signal)
      .then(setActions)
      // The action filter then offers only "All actions"; the event list reports the error.
      .catch(() => undefined)
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    auditApi
      .listAuditEvents(toAuditQuery(query.filters, query.page), controller.signal)
      .then((data) => {
        if (active) setList({ status: 'ready', data })
      })
      .catch((error: unknown) => {
        if (!active) return
        setList({ status: 'error', error })
        // A stale role: refresh identity so the 403 page and navigation update.
        if (isForbidden(error)) void refreshUser()
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [query, refreshUser])

  const update = useCallback((next: (current: typeof query) => Pick<typeof query, 'filters' | 'page'>) => {
    setList({ status: 'loading' })
    setQuery((current) => ({ ...next(current), revision: current.revision + 1 }))
  }, [])

  const setFilters = useCallback(
    (patch: Partial<AuditFilters>) => update((current) => ({ filters: { ...current.filters, ...patch }, page: 1 })),
    [update],
  )
  const clearFilters = useCallback(() => update(() => ({ filters: EMPTY_FILTERS, page: 1 })), [update])
  const goToPage = useCallback((page: number) => update((current) => ({ filters: current.filters, page })), [update])
  const reload = useCallback(() => update((current) => current), [update])

  const rangeInvalid =
    list.status === 'error' && list.error instanceof ApiError && list.error.errorCode === AUDIT_ERROR_CODES.invalidRange

  return { filters: query.filters, list, actions, rangeInvalid, setFilters, clearFilters, goToPage, reload }
}
