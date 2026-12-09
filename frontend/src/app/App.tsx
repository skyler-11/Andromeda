import { useEffect, useMemo } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'

import { MODULE_CATALOG } from '@/modules'
import { AuthProvider } from '@/platform/auth/AuthProvider.view'
import { SessionQueryProvider } from '@/platform/auth/SessionQueryProvider.view'
import { PreferencesProvider } from '@/platform/preferences/PreferencesProvider.view'
import { ReconnectingBanner } from '@/platform/connection/ReconnectingBanner.view'
import { setReportingAppVersion } from '@/platform/errors/reporting'
import { MaintenanceProvider } from '@/platform/maintenance/MaintenanceProvider.view'
import type { AppMeta } from '@/platform/meta/meta.api'
import { useAppMeta } from '@/platform/meta/meta.hook'
import { Loading, StartupError } from '@/platform/pages/pages.view'
import type { FrontendModule } from '@/platform/registry/registry'
import { UiProvider } from '@/platform/ui'

import { buildRoutes } from './routes'

function ReadyApp({ meta, catalog }: { meta: AppMeta; catalog: readonly FrontendModule[] }) {
  const router = useMemo(() => createBrowserRouter(buildRoutes(meta, catalog)), [meta, catalog])
  useEffect(() => {
    document.title = meta.name
  }, [meta.name])
  useEffect(() => {
    // Browser error reports name the version they came from.
    setReportingAppVersion(meta.version)
  }, [meta.version])
  return (
    <MaintenanceProvider initial={meta.maintenance}>
      <AuthProvider>
        <PreferencesProvider>
          <SessionQueryProvider>
            <ReconnectingBanner />
            <RouterProvider router={router} />
          </SessionQueryProvider>
        </PreferencesProvider>
      </AuthProvider>
    </MaintenanceProvider>
  )
}

function AppContent({ catalog }: { catalog: readonly FrontendModule[] }) {
  const state = useAppMeta()
  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <StartupError error={state.error} />
  return <ReadyApp meta={state.meta} catalog={catalog} />
}

export function App({ catalog = MODULE_CATALOG }: { catalog?: readonly FrontendModule[] }) {
  return (
    <UiProvider>
      <AppContent catalog={catalog} />
    </UiProvider>
  )
}
