import type { ReactNode } from 'react'

import { MaintenanceContext, useMaintenanceState, type MaintenanceInfo } from './maintenance.hook'

export function MaintenanceProvider({ initial, children }: { initial: MaintenanceInfo; children: ReactNode }) {
  const state = useMaintenanceState(initial)
  return <MaintenanceContext value={state}>{children}</MaintenanceContext>
}
