import type { ComponentType } from 'react'
import type { RouteObject } from 'react-router'

import type { Role } from '@/platform/auth/auth.api'
import type { Tint } from '@/platform/ui/core/tone'
import type { IconComponent } from '@/platform/ui/icon'

export type NavSection = 'main' | 'admin'

export type NavItem = {
  label: string
  path: string
  /** Shown in a tinted tile in the sidebar (alone when it is collapsed); e.g. from `@heroicons/react/24/outline`. */
  icon?: IconComponent
  /** Sidebar group; defaults to 'main'. */
  section?: NavSection
  /** Lowest role that sees the entry. Hiding is a convenience; the backend enforces access. */
  minRole?: Role
  /** Tint of the sidebar's icon tile while inactive; defaults to the section's (Main: primary, Administration: a calm companion of the accent). The active entry always uses the accent. */
  accent?: Tint
  /** One line shown on the home page's quick-link card. */
  description?: string
}

/** Frontend half of an optional module. Its `name` matches the backend module name. */
export type FrontendModule = {
  name: string
  routes: RouteObject[]
  nav: NavItem[]
  /** Icons for this module's home-page stat cards, keyed by the backend card `key`. */
  dashboardIcons?: Record<string, IconComponent>
  /**
   * A panel in System health → Retention (SUPER_ADMIN) for cleaning up this module's stored data,
   * usually built from the platform's `PurgeFlow`.
   */
  retention?: ComponentType
}

/** Frontend half of an app feature: always on, so it has no backend module name. */
export type FrontendFeature = Omit<FrontendModule, 'name' | 'retention'>

/**
 * Keep only modules the backend reports as enabled. Hiding UI is a convenience; the backend still
 * enforces access because disabled modules register no routes.
 */
export function selectEnabledModules(
  catalog: readonly FrontendModule[],
  enabledNames: readonly string[],
): FrontendModule[] {
  const enabled = new Set(enabledNames)
  return catalog.filter((module) => enabled.has(module.name))
}
