/** System health tabs, in order; the open one is the `tab` query parameter. */
export const SYSTEM_TABS = ['overview', 'health', 'maintenance', 'alerts', 'performance', 'errors', 'logs', 'backups', 'retention'] as const
export type SystemTab = (typeof SYSTEM_TABS)[number]

/** Address (query string) of a System health tab, e.g. the Logs tab filtered to one request. */
export function systemTabSearch(tab: SystemTab, requestId?: string): string {
  const params = new URLSearchParams({ tab })
  if (requestId) params.set('requestId', requestId)
  return `?${params}`
}
