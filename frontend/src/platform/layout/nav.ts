import { Cog6ToothIcon, HomeIcon, ServerStackIcon, UsersIcon } from '@heroicons/react/24/outline'

import type { Role } from '@/platform/auth/auth.api'
import { hasRole } from '@/platform/auth/roles'
import type { NavItem, NavSection } from '@/platform/registry/registry'
import { tintClass, type Tint } from '@/platform/ui/core/tone'

import { LAYOUT_TEXT } from './layout.messages'

export const PLATFORM_ADMIN_NAV: NavItem[] = [
  {
    label: LAYOUT_TEXT.users,
    path: '/admin/users',
    icon: UsersIcon,
    section: 'admin',
    minRole: 'ADMIN',
    description: LAYOUT_TEXT.usersDescription,
  },
  {
    label: LAYOUT_TEXT.system,
    path: '/admin/system',
    icon: ServerStackIcon,
    section: 'admin',
    minRole: 'SUPER_ADMIN',
    description: LAYOUT_TEXT.systemDescription,
  },
]

/** Platform entries, contributed through the same mechanism as modules and features. */
export const PLATFORM_NAV: NavItem[] = [
  { label: LAYOUT_TEXT.home, path: '/', icon: HomeIcon },
  {
    label: LAYOUT_TEXT.controlCenter,
    path: '/admin',
    icon: Cog6ToothIcon,
    section: 'admin',
    minRole: 'ADMIN',
    description: LAYOUT_TEXT.controlCenterDescription,
  },
]

const SECTION_ORDER: readonly NavSection[] = ['main', 'admin']

/**
 * Each section's tile tint; an entry's own `accent` wins. Administration uses the accent's calm
 * companion (the brand's secondary tint until a personal accent is picked), so the two sections
 * never clash; an active entry always uses the accent itself.
 */
export type NavTint = Tint | 'companion'

export const SECTION_ACCENTS: Record<NavSection, NavTint> = { main: 'primary', admin: 'companion' }

export const navTintClass: Record<NavTint, string> = { ...tintClass, companion: 'tint-companion' }

export function accentOf(item: NavItem): NavTint {
  return item.accent ?? SECTION_ACCENTS[item.section ?? 'main']
}

export type NavGroup = { section: NavSection; label: string; items: NavItem[] }

/**
 * The entry a path belongs to: an exact match, or the longest entry whose path is a parent of it
 * (`/requests/42` belongs to `/requests`). Home (`/`) only matches itself.
 */
export function navItemFor(items: readonly NavItem[], pathname: string): NavItem | undefined {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  let best: NavItem | undefined
  for (const item of items) {
    const matches = item.path === path || (item.path !== '/' && path.startsWith(`${item.path}/`))
    if (matches && (!best || item.path.length > best.path.length)) best = item
  }
  return best
}

/** Entries the role may see, grouped by section in a fixed order; empty sections are dropped. */
export function navGroupsFor(items: readonly NavItem[], role: Role): NavGroup[] {
  const visible = items.filter((item) => !item.minRole || hasRole(role, item.minRole))
  return SECTION_ORDER.map((section) => ({
    section,
    label: LAYOUT_TEXT.sections[section],
    items: visible.filter((item) => (item.section ?? 'main') === section),
  })).filter((group) => group.items.length > 0)
}
