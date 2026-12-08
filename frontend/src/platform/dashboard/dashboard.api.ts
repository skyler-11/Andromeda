import { api, unwrap } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type DashboardCard = components['schemas']['DashboardCard']
export type DashboardData = components['schemas']['DashboardData']

/** Stat cards for the signed-in user; the server filters them by role and enabled modules. */
export function fetchDashboard(signal: AbortSignal): Promise<DashboardData> {
  return unwrap(api.GET('/api/v1/dashboard', { signal }))
}
