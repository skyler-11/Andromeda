import type { RouteObject } from 'react-router'

export type NavItem = {
  label: string
  path: string
}

/** Frontend half of an optional module. Its `name` matches the backend module name. */
export type FrontendModule = {
  name: string
  routes: RouteObject[]
  nav: NavItem[]
}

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
