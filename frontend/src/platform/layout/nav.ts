import { HomeIcon, ServerStackIcon, UsersIcon } from '@heroicons/react/24/outline'

import type { Role } from '@/platform/auth/auth.api'
import { hasRole } from '@/platform/auth/roles'
import type { NavItem, NavSection } from '@/platform/registry/registry'
import type { Tint } from '@/platform/ui/core/tone'

import { LAYOUT_TEXT } from './layout.messages'

/** Platform entries, contributed through the same mechanism as modules and features. */
export const PLATFORM_NAV: NavItem[] = [
  { label: LAYOUT_TEXT.home, path: '/', icon: HomeIcon },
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

const SECTION_ORDER: readonly NavSection[] = ['main', 'admin']

/** Each section's accent; an entry's own `accent` wins. Unknown sections fall back to neutral. */
export const SECTION_ACCENTS: Record<NavSection, Tint> = { main: 'primary', admin: 'secondary' }

export function accentOf(item: NavItem): Tint {
  return item.accent ?? SECTION_ACCENTS[item.section ?? 'main'] ?? 'neutral'
}

export type NavGroup = { section: NavSection; label: string; items: NavItem[] }

/** Entries the role may see, grouped by section in a fixed order; empty sections are dropped. */
export function navGroupsFor(items: readonly NavItem[], role: Role): NavGroup[] {
  const visible = items.filter((item) => !item.minRole || hasRole(role, item.minRole))
  return SECTION_ORDER.map((section) => ({
    section,
    label: LAYOUT_TEXT.sections[section],
    items: visible.filter((item) => (item.section ?? 'main') === section),
  })).filter((group) => group.items.length > 0)
}
