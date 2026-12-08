import { lazy, Suspense } from 'react'

import { Loading } from '@/platform/pages/pages.view'

// Loaded on first visit: few users open these pages, so the main bundle stays smaller.
const SystemHealthPage = lazy(() => import('@/platform/system/SystemHealth.view').then((module) => ({ default: module.SystemHealthPage })))
const DevicesPage = lazy(() => import('@/platform/sessions/Devices.view').then((module) => ({ default: module.DevicesPage })))

export function SystemHealthRoute() {
  return (
    <Suspense fallback={<Loading />}>
      <SystemHealthPage />
    </Suspense>
  )
}

export function DevicesRoute() {
  return (
    <Suspense fallback={<Loading />}>
      <DevicesPage />
    </Suspense>
  )
}