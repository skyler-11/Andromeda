import { useQuery, useQueryClient } from '@tanstack/react-query'

import * as calendar from './calendar.api'

export const CALENDAR_KEY = ['calendar'] as const

export function useCalendar(start: string, end: string) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: [...CALENDAR_KEY, start, end],
    queryFn: ({ signal }) => calendar.getCalendar(start, end, signal),
    refetchInterval: 30_000,
  })
  return { query, refresh: () => queryClient.invalidateQueries({ queryKey: CALENDAR_KEY }) }
}
