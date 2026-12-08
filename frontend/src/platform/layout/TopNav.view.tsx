import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { Link, NavLink, useLocation } from 'react-router'

import type { NavItem } from '@/platform/registry/registry'
import { cn, tintClass } from '@/platform/ui'

import { LAYOUT_TEXT } from './layout.messages'
import { accentOf, type NavGroup } from './nav'

const entryClass = (active: boolean) =>
  cn(
    'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
    active ? 'bg-(--tint-soft) font-semibold text-fg' : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  )

function ItemIcon({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors',
        active ? 'bg-(--tint-solid) text-(--tint-on-solid)' : 'bg-(--tint-tile) text-(--tint-fg)',
      )}
    >
      {Icon ? <Icon className="size-4" /> : <span className="text-xs font-semibold">{item.label.charAt(0)}</span>}
    </span>
  )
}

const isActive = (item: NavItem, pathname: string) =>
  item.path === '/' ? pathname === '/' : pathname === item.path || pathname.startsWith(`${item.path}/`)

/** A section other than Main: a menu button whose items are the section's pages. */
function SectionMenu({ group, pathname }: { group: NavGroup; pathname: string }) {
  const active = group.items.some((item) => isActive(item, pathname))
  return (
    <Menu>
      <MenuButton className={cn(entryClass(active), tintClass[accentOf(group.items[0] as NavItem)])}>
        {group.label}
        <ChevronDownIcon aria-hidden="true" className="size-4" />
      </MenuButton>
      <MenuItems
        anchor="bottom start"
        className="z-50 min-w-60 animate-pop-in rounded-xl border border-border bg-surface-raised p-1.5 elevate-xl [--anchor-gap:6px] focus:outline-none"
      >
        {group.items.map((item) => {
          const current = isActive(item, pathname)
          return (
            <MenuItem key={item.path}>
              <Link
                to={item.path}
                aria-current={current ? 'page' : undefined}
                className={cn('flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm text-fg data-focus:bg-(--tint-soft)', tintClass[accentOf(item)], current && 'font-semibold')}
              >
                <ItemIcon item={item} active={current} />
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
 * Optional horizontal navigation (Personalize → Navigation → Top bar), for wide screens. Main
 * entries are links; other sections open as menus. Small screens use the drawer instead.
 */
export function TopNav({ groups }: { groups: readonly NavGroup[] }) {
  const { pathname } = useLocation()
  return (
    <nav aria-label={LAYOUT_TEXT.mainNav} className="flex flex-wrap items-center gap-1">
      {groups.map((group) =>
        group.section === 'main' ? (
          <ul key={group.section} aria-label={group.label} className="flex flex-wrap items-center gap-1">
            {group.items.map((item) => (
              <li key={item.path} className={tintClass[accentOf(item)]}>
                <NavLink to={item.path} end={item.path === '/'} className={({ isActive: active }) => entryClass(active)}>
                  {({ isActive: active }) => (
                    <>
                      <ItemIcon item={item} active={active} />
                      {item.label}
                    </>
                  )}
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
