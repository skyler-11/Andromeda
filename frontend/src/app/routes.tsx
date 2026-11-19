import type { RouteObject } from 'react-router'

import { FEATURE_NAV, FEATURE_ROUTES } from '@/features'
import { AppShell } from '@/platform/layout/AppShell.view'
import type { AppMeta } from '@/platform/meta/meta.api'
import { Home, NotFound } from '@/platform/pages/pages.view'
import { selectEnabledModules, type FrontendModule } from '@/platform/registry/registry'

/** Compose platform, enabled-module and feature routes into one route tree. */
export function buildRoutes(meta: AppMeta, catalog: readonly FrontendModule[]): RouteObject[] {
  const modules = selectEnabledModules(catalog, meta.modules)
  const nav = [...modules.flatMap((module) => module.nav), ...FEATURE_NAV]
  return [
    {
      path: '/',
      element: <AppShell appName={meta.name} nav={nav} />,
      children: [
        { index: true, element: <Home appName={meta.name} modules={meta.modules} /> },
        ...modules.flatMap((module) => module.routes),
        ...FEATURE_ROUTES,
        { path: '*', element: <NotFound /> },
      ],
    },
  ]
}
