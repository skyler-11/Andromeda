import type { RouteObject } from 'react-router'

import type { FrontendFeature, NavItem } from '@/platform/registry/registry'
import type { IconComponent } from '@/platform/ui/icon'

import { requestsFeature } from './requests'

/**
 * This app's own pages. `requests` is an example; remove its import and list entry (and its line in
 * `help.ts`) when you delete it. See "Adding a feature" in docs/frontend-design-system.md.
 */
const FEATURES: FrontendFeature[] = [requestsFeature]

export const FEATURE_ROUTES: RouteObject[] = FEATURES.flatMap((feature) => feature.routes)
export const FEATURE_NAV: NavItem[] = FEATURES.flatMap((feature) => feature.nav)
/** Icons for the features' home-page stat cards, keyed by the backend card `key`. */
export const FEATURE_DASHBOARD_ICONS: Record<string, IconComponent> = Object.assign(
  {},
  ...FEATURES.map((feature) => feature.dashboardIcons ?? {}),
)
