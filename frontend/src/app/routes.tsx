import { lazy, Suspense } from 'react'
import type { RouteObject } from 'react-router'

import { FEATURE_NAV, FEATURE_ROUTES } from '@/features'
import { AccountMenu } from '@/platform/auth/AccountMenu.view'
import { RequireAuth, RequireRole } from '@/platform/auth/AuthProvider.view'
import { ChangePasswordPage } from '@/platform/auth/ChangePassword.view'
import { SignInPage } from '@/platform/auth/SignIn.view'
import { NotFoundPage } from '@/platform/errors/ErrorPage.view'
import { AppShell } from '@/platform/layout/AppShell.view'
import { PLATFORM_NAV } from '@/platform/layout/nav'
import type { AppMeta } from '@/platform/meta/meta.api'
import { Home, Loading } from '@/platform/pages/pages.view'
import { selectEnabledModules, type FrontendModule } from '@/platform/registry/registry'
import { UserManagementPage } from '@/platform/users/Users.view'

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
  return [
    { path: '/login', element: <SignInPage appName={meta.name} /> },
    {
      path: '/',
      element: (
        <RequireAuth>
          <AppShell appName={meta.name} nav={nav} account={<AccountMenu />} />
        </RequireAuth>
      ),
      children: [
        { index: true, element: <Home appName={meta.name} modules={meta.modules} /> },
        { path: 'account/password', element: <ChangePasswordPage /> },
        {
          path: 'admin/users',
          element: (
            <RequireRole minRole="ADMIN">
              <UserManagementPage />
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
