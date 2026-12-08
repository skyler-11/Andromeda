import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

import { onMaintenance } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'
import { fetchAppMeta } from '@/platform/meta/meta.api'

export type MaintenanceInfo = components['schemas']['MaintenanceInfo']

export type MaintenanceState = {
  info: MaintenanceInfo
  /** Apply a known state, e.g. after a SUPER_ADMIN switched maintenance. */
  set: (info: MaintenanceInfo) => void
  /** Re-read `/meta` now. Failures keep the current state (the server may be restarting). */
  refresh: () => Promise<void>
}

const OFF: MaintenanceInfo = { enabled: false, message: null, since: null }

/** How often `/meta` is re-read while maintenance is on, to notice when it ends. */
export const MAINTENANCE_POLL_MS = 30_000

// The default lets components that show maintenance state render outside the provider (tests).
export const MaintenanceContext = createContext<MaintenanceState>({ info: OFF, set: () => undefined, refresh: async () => undefined })

export function useMaintenance(): MaintenanceState {
  return useContext(MaintenanceContext)
}

/** State behind MaintenanceProvider: starts from `/meta`, follows 503 MAINTENANCE answers and polls while on. */
export function useMaintenanceState(initial: MaintenanceInfo): MaintenanceState {
  const [info, setInfo] = useState<MaintenanceInfo>(initial)

  const refresh = useCallback(async () => {
    try {
      setInfo((await fetchAppMeta()).maintenance)
    } catch {
      // Keep the last known state; the reconnecting banner reports unreachable servers.
    }
  }, [])

  useEffect(
    () =>
      onMaintenance((message) =>
        setInfo((current) => ({ enabled: true, message, since: current.enabled ? current.since : null })),
      ),
    [],
  )

  useEffect(() => {
    if (!info.enabled) return
    const timer = window.setInterval(() => void refresh(), MAINTENANCE_POLL_MS)
    return () => window.clearInterval(timer)
  }, [info.enabled, refresh])

  return useMemo(() => ({ info, set: setInfo, refresh }), [info, refresh])
}
