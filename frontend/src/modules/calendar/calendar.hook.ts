import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useToast } from '@/platform/ui'

import * as calendar from './calendar.api'
import { CALENDAR_TEXT } from './calendar.messages'

export const CALENDAR_KEY = ['calendar'] as const

export function useCalendar(start: string, end: string) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const query = useQuery({
    queryKey: [...CALENDAR_KEY, start, end],
    queryFn: ({ signal }) => calendar.getCalendar(start, end, signal),
    refetchInterval: 30_000,
  })
  async function complete(operation: Promise<unknown>) {
    await operation
    await queryClient.invalidateQueries({ queryKey: CALENDAR_KEY })
    toast.success(CALENDAR_TEXT.saved)
  }

  return {
    query,
    createEvent: (draft: calendar.EventDraft) => complete(calendar.createEvent(draft)),
    getEvent: calendar.getEvent,
    updateEvent: (event: calendar.CalendarEvent, draft: calendar.EventDraft) =>
      complete(calendar.updateEvent(event.id, event.version, draft)),
    updateOccurrence: (item: calendar.Occurrence, draft: calendar.EventDraft) => complete(calendar.updateOccurrence(item, draft)),
    remove: (item: calendar.Occurrence, one: boolean) =>
      complete(one ? calendar.deleteOccurrence(item) : calendar.deleteEvent(item.id, item.version)),
    updateWeek: (week: calendar.Week) => complete(calendar.updateWeek(week)),
  }
}

export function useCalendarSeries(page: number) {
  return useQuery({
    queryKey: [...CALENDAR_KEY, 'series', page],
    queryFn: ({ signal }) => calendar.listSeries(page, signal),
  })
}

export function useCalendarExceptions(id: number) {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: [...CALENDAR_KEY, 'exceptions', id],
    gcTime: 0,
    queryFn: async ({ signal }) => {
      // Read the version first: an edit between reads must cause a conflict, not authorize a newer write.
      const { version } = await calendar.getEvent(id, signal)
      const items = await calendar.listExceptions(id, signal)
      return { version, items }
    },
  })
  const restore = useMutation({
    mutationFn: ({ original, version }: { original: string; version: number }) =>
      calendar.restoreOccurrence(id, original, version),
    onSuccess: () => client.invalidateQueries({ queryKey: CALENDAR_KEY }),
  })
  function refresh() {
    restore.reset()
    void query.refetch()
  }
  return { query, restore, refresh }
}
