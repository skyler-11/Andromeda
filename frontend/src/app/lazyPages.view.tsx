import { lazy, Suspense } from 'react'

import type { LandingConfig } from '@/platform/landing/landing'
import { Loading } from '@/platform/pages/pages.view'
import type { RetentionPanel } from '@/platform/system/RetentionTab.view'

// Loaded on first visit: few users open these pages, so the main bundle stays smaller.
const SystemHealthPage = lazy(() => import('@/platform/system/SystemHealth.view').then((module) => ({ default: module.SystemHealthPage })))
const UserManagementPage = lazy(() => import('@/platform/users/Users.view').then((module) => ({ default: module.UserManagementPage })))
const HelpPages = lazy(() => import('@/help/HelpRoute.view').then((module) => ({ default: module.HelpRoute })))
const WhatsNew = lazy(() => import('./WhatsNewRoute.view').then((module) => ({ default: module.WhatsNewRoute })))
const DevicesPage = lazy(() => import('@/platform/sessions/Devices.view').then((module) => ({ default: module.DevicesPage })))
const Landing = lazy(() => import('./LandingRoute.view').then((module) => ({ default: module.LandingRoute })))

/** The optional public landing page: only apps that set `LANDING` load it. */
export function LandingPageRoute({ appName, config }: { appName: string; config: LandingConfig }) {
  return (
    <Suspense fallback={<Loading />}>
      <Landing appName={appName} config={config} />
    </Suspense>
  )
}

export function SystemHealthRoute({ modules, retention }: { modules: readonly string[]; retention: readonly RetentionPanel[] }) {
  return (
    <Suspense fallback={<Loading />}>
      <SystemHealthPage modules={modules} retention={retention} />
    </Suspense>
  )
}

export function UsersRoute({ passwordLinks }: { passwordLinks: boolean }) {
  return (
    <Suspense fallback={<Loading />}>
      <UserManagementPage passwordLinks={passwordLinks} />
    </Suspense>
  )
}

export function HelpPagesRoute({ modules }: { modules: readonly string[] }) {
  return (
    <Suspense fallback={<Loading />}>
      <HelpPages modules={modules} />
    </Suspense>
  )
}

export function WhatsNewPageRoute({ version }: { version: string }) {
  return (
    <Suspense fallback={<Loading />}>
      <WhatsNew version={version} />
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