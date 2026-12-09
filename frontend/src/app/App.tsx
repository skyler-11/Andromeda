import { useEffect, useMemo } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'

import { MODULE_CATALOG } from '@/modules'
import { AuthProvider } from '@/platform/auth/AuthProvider.view'
import { AuthPanelContext } from '@/platform/auth/authPanel'
import { SessionQueryProvider } from '@/platform/auth/SessionQueryProvider.view'
import { PreferencesProvider } from '@/platform/preferences/PreferencesProvider.view'
import { ReconnectingBanner } from '@/platform/connection/ReconnectingBanner.view'
import { setReportingAppVersion } from '@/platform/errors/reporting'
import { setDocumentAppName } from '@/platform/layout/documentTitle.hook'
import { MaintenanceProvider } from '@/platform/maintenance/MaintenanceProvider.view'
import type { AppMeta } from '@/platform/meta/meta.api'
import { useAppMeta } from '@/platform/meta/meta.hook'
import { Loading, StartupError } from '@/platform/pages/pages.view'
import type { FrontendModule } from '@/platform/registry/registry'
import type { LandingConfig } from '@/platform/landing/landing'
import { UiProvider } from '@/platform/ui'
import { routePatternOf, setVitalsRoute } from '@/platform/vitals/vitals'

import { AUTH_PANEL, LANDING } from './brand'
import { buildRoutes } from './routes'

type ReadyAppProps = { meta: AppMeta; catalog: readonly FrontendModule[]; landing: LandingConfig | null }

function ReadyApp({ meta, catalog, landing }: ReadyAppProps) {
  const router = useMemo(() => createBrowserRouter(buildRoutes(meta, catalog, landing)), [meta, catalog, landing])
  useEffect(() => {
    setDocumentAppName(meta.name)
  }, [meta.name])
  useEffect(() => {
    // Browser error reports name the version they came from.
    setReportingAppVersion(meta.version)
  }, [meta.version])
  useEffect(() => {
    // Web Vitals are reported per route pattern (`/requests/:id`), never the raw address.
    const update = (state: typeof router.state) => setVitalsRoute(routePatternOf(state.matches.map((match) => match.route.path)))
    update(router.state)
    return router.subscribe(update)
  }, [router])
  return (
    <MaintenanceProvider initial={meta.maintenance}>
      <AuthProvider appKey={meta.shortName}>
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

function AppContent({ catalog, landing }: Omit<ReadyAppProps, 'meta'>) {
  const state = useAppMeta()
  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <StartupError error={state.error} />
  return <ReadyApp meta={state.meta} catalog={catalog} landing={landing} />
}

type AppProps = {
  catalog?: readonly FrontendModule[]
  /** The public landing page (brand.ts `LANDING`); tests pass their own. */
  landing?: LandingConfig | null
}

export function App({ catalog = MODULE_CATALOG, landing = LANDING }: AppProps) {
  return (
    <UiProvider>
      <AuthPanelContext value={AUTH_PANEL}>
        <AppContent catalog={catalog} landing={landing} />
      </AuthPanelContext>
    </UiProvider>
  )
}
