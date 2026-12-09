import { lazy, Suspense } from 'react'
import type { RouteObject } from 'react-router'

import { FEATURE_DASHBOARD_ICONS, FEATURE_NAV, FEATURE_ROUTES } from '@/features'
import { AccountMenu } from '@/platform/auth/AccountMenu.view'
import { RequireAuth, RequireRole } from '@/platform/auth/AuthProvider.view'
import { ChangePasswordPage } from '@/platform/auth/ChangePassword.view'
import { PLATFORM_DASHBOARD_ICONS } from '@/platform/dashboard/dashboard.icons'
import { DashboardPage } from '@/platform/dashboard/Dashboard.view'
import { SetPasswordPage } from '@/platform/auth/SetPassword.view'
import { SignInPage } from '@/platform/auth/SignIn.view'
import { NotFoundPage } from '@/platform/errors/ErrorPage.view'
import { PageErrorBoundary } from '@/platform/errors/PageErrorBoundary.view'
import { AppShell } from '@/platform/layout/AppShell.view'
import { PLATFORM_NAV } from '@/platform/layout/nav'
import { PersonalizeMenu } from '@/platform/preferences/Personalize.view'
import type { AppMeta } from '@/platform/meta/meta.api'
import { Loading } from '@/platform/pages/pages.view'
import { selectEnabledModules, type FrontendModule } from '@/platform/registry/registry'

import { DevicesRoute, HelpPagesRoute, SystemHealthRoute, UsersRoute, WhatsNewPageRoute } from './lazyPages.view'
import { SIGN_IN_TILES } from './brand'

// Development-only component gallery. The condition is a build-time constant, so production
// builds drop this block and the gallery chunk entirely.
const DEV_ROUTES: RouteObject[] = []
if (import.meta.env.DEV) {
  const Gallery = lazy(() => import('@/platform/ui/gallery/Gallery.view').then((module) => ({ default: module.Gallery })))
  DEV_ROUTES.push({
    path: 'dev/ui',
    element: (
      <Suspense fallback={<Loading />}>
        <Gallery />
      </Suspense>
    ),
  })
}

/** Compose platform, enabled-module and feature routes. Everything except /login needs sign-in. */
export function buildRoutes(meta: AppMeta, catalog: readonly FrontendModule[]): RouteObject[] {
  const modules = selectEnabledModules(catalog, meta.modules)
  const nav = [...PLATFORM_NAV, ...modules.flatMap((module) => module.nav), ...FEATURE_NAV]
  const icons = Object.assign(
    {},
    PLATFORM_DASHBOARD_ICONS,
    ...modules.map((module) => module.dashboardIcons ?? {}),
    FEATURE_DASHBOARD_ICONS,
  )
  const retention = modules.flatMap((module) => (module.retention ? [{ name: module.name, Panel: module.retention }] : []))
  return [
    {
      path: '/login',
      element: (
        <PageErrorBoundary standalone>
          <SignInPage appName={meta.name} tiles={SIGN_IN_TILES} />
        </PageErrorBoundary>
      ),
    },
    // Public and outside RequireAuth: reached from an emailed link, signed in or not.
    {
      path: '/set-password',
      element: (
        <PageErrorBoundary standalone>
          <SetPasswordPage appName={meta.name} />
        </PageErrorBoundary>
      ),
    },
    {
      path: '/',
      element: (
        <RequireAuth appName={meta.name}>
          <AppShell appName={meta.name} version={meta.version} nav={nav} account={<AccountMenu version={meta.version} />} personalize={<PersonalizeMenu />} />
        </RequireAuth>
      ),
      children: [
        { index: true, element: <DashboardPage appName={meta.name} modules={meta.modules} nav={nav} icons={icons} /> },
        { path: 'account/password', element: <ChangePasswordPage /> },
        { path: 'account/sessions', element: <DevicesRoute /> },
        { path: 'help', element: <HelpPagesRoute modules={meta.modules} /> },
        { path: 'help/:slug', element: <HelpPagesRoute modules={meta.modules} /> },
        { path: 'whats-new', element: <WhatsNewPageRoute version={meta.version} /> },
        { path: 'whats-new/:version', element: <WhatsNewPageRoute version={meta.version} /> },
        {
          path: 'admin/users',
          element: (
            <RequireRole minRole="ADMIN">
              <UsersRoute passwordLinks={meta.passwordLinks} />
            </RequireRole>
          ),
        },
        {
          path: 'admin/system',
          element: (
            <RequireRole minRole="SUPER_ADMIN">
              <SystemHealthRoute modules={meta.modules} retention={retention} />
            </RequireRole>
          ),
        },
        ...modules.flatMap((module) => module.routes),
        ...FEATURE_ROUTES,
        ...DEV_ROUTES,
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ]
}
