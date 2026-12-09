import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'

import { remoteState } from '@/platform/api/query'

import { fetchDashboard } from './dashboard.api'

export const DASHBOARD_KEY = ['dashboard'] as const

export function useDashboard() {
  const query = useQuery({ queryKey: DASHBOARD_KEY, queryFn: ({ signal }) => fetchDashboard(signal) })
  const { refetch } = query
  const reload = useCallback(() => void refetch(), [refetch])
  return { state: remoteState(query), reload }
}
