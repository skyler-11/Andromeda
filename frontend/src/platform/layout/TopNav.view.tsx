import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { Link, NavLink, useLocation } from 'react-router'

import type { NavItem } from '@/platform/registry/registry'
import { cn, menuItemClasses, menuPanelClasses } from '@/platform/ui'

import { LAYOUT_TEXT } from './layout.messages'
import type { NavGroup } from './nav'

/**
 * Entries in the gradient top bar (its `topbar` tokens keep white text readable on every stop):
 * the active one is a soft filled pill with a light ring, bold text and `aria-current`.
 */
const entryClass = (active: boolean) =>
  cn(
    'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm whitespace-nowrap transition-colors',
    active ? 'bg-accent-quiet font-semibold text-accent ring-1 ring-white/40 ring-inset' : 'font-medium text-fg-muted hover:bg-surface-muted hover:text-fg',
  )

const isActive = (item: NavItem, pathname: string) =>
  item.path === '/' ? pathname === '/' : pathname === item.path || pathname.startsWith(`${item.path}/`)

/** A section other than Main: a menu button whose items are the section's pages. */
function SectionMenu({ group, pathname }: { group: NavGroup; pathname: string }) {
  const active = group.items.some((item) => isActive(item, pathname))
  return (
    <Menu>
      <MenuButton className={entryClass(active)}>
        {group.label}
        <ChevronDownIcon aria-hidden="true" className="size-4 opacity-70" />
      </MenuButton>
      <MenuItems transition anchor="bottom start" className={cn(menuPanelClasses, 'min-w-60')}>
        {group.items.map((item) => {
          const current = isActive(item, pathname)
          const Icon = item.icon
          return (
            <MenuItem key={item.path}>
              <Link to={item.path} aria-current={current ? 'page' : undefined} className={cn(menuItemClasses(), current && 'font-semibold')}>
                {Icon && <Icon aria-hidden="true" className={cn('size-4 shrink-0', current ? 'text-accent' : 'text-fg-muted')} />}
                {item.label}
              </Link>
            </MenuItem>
          )
        })}
      </MenuItems>
    </Menu>
  )
}

/**
 * Navigation inside the single top bar (Personalize → Navigation → Top bar), for wide screens.
 * Main entries are links; other sections open as menus. Small screens use the drawer instead.
 */
export function TopNav({ groups }: { groups: readonly NavGroup[] }) {
  const { pathname } = useLocation()
  return (
    <nav aria-label={LAYOUT_TEXT.mainNav} className="flex min-w-0 items-center gap-0.5">
      {groups.map((group) =>
        group.section === 'main' ? (
          <ul key={group.section} aria-label={group.label} className="flex min-w-0 items-center gap-0.5">
            {group.items.map((item) => (
              <li key={item.path}>
                <NavLink to={item.path} end={item.path === '/'} className={({ isActive: active }) => entryClass(active)}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        ) : (
          <SectionMenu key={group.section} group={group} pathname={pathname} />
        ),
      )}
    </nav>
  )
}
