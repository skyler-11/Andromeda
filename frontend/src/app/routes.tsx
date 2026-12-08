import type { RouteObject } from 'react-router'

import { FEATURE_NAV, FEATURE_ROUTES } from '@/features'
import { AccountMenu } from '@/platform/auth/AccountMenu.view'
import { RequireAuth } from '@/platform/auth/AuthProvider.view'
import { ChangePasswordPage } from '@/platform/auth/ChangePassword.view'
import { SignInPage } from '@/platform/auth/SignIn.view'
import { AppShell } from '@/platform/layout/AppShell.view'
import type { AppMeta } from '@/platform/meta/meta.api'
import { Home, NotFound } from '@/platform/pages/pages.view'
import { selectEnabledModules, type FrontendModule } from '@/platform/registry/registry'
import { UserManagementPage } from '@/platform/users/Users.view'

/** Compose platform, enabled-module and feature routes. Everything except /login needs sign-in. */
export function buildRoutes(meta: AppMeta, catalog: readonly FrontendModule[]): RouteObject[] {
  const modules = selectEnabledModules(catalog, meta.modules)
  const nav = [...modules.flatMap((module) => module.nav), ...FEATURE_NAV]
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
        { path: 'admin/users', element: <UserManagementPage /> },
        ...modules.flatMap((module) => module.routes),
        ...FEATURE_ROUTES,
        { path: '*', element: <NotFound /> },
      ],
    },
  ]
}
