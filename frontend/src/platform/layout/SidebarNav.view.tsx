import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { useId } from 'react'
import { NavLink } from 'react-router'

import type { NavItem } from '@/platform/registry/registry'
import { cn } from '@/platform/ui'

import { useClosedSections } from './layout.hook'
import { LAYOUT_TEXT } from './layout.messages'
import { accentOf, navTintClass, type NavGroup } from './nav'

type SidebarNavProps = {
  groups: readonly NavGroup[]
  /** Icon-only rail; labels stay available to screen readers and as tooltips. */
  collapsed?: boolean
  scrollable?: boolean
  quietRail?: boolean
  onNavigate?: () => void
}

/**
 * Each entry has a tinted icon tile: the accent's tint in the main section, its calm companion in
 * Administration. The active entry, in every section, uses the accent: a soft accent fill with an
 * accent bar, accent text and an accent-filled tile; hovering an entry rings its tile in gold.
 */
const entryClass = (active: boolean, collapsed: boolean) =>
  cn(
    'group relative flex h-nav items-center gap-3 rounded-md text-sm transition-colors',
    collapsed ? 'mx-auto w-11 justify-center' : 'pr-2.5 pl-1.5',
    active
      ? 'bg-accent-quiet font-semibold text-accent before:absolute before:inset-y-2 before:-left-1.5 before:w-1 before:rounded-full before:bg-accent'
      : // Quieter than the active fill, so a hovered entry never looks like the current page.
        'font-medium text-fg-muted hover:bg-row-hover hover:text-fg',
    collapsed && active && 'before:-left-2.5',
  )

const tileClass = (active: boolean, quietRail: boolean) =>
  cn(
    'inline-flex size-tile shrink-0 items-center justify-center rounded-md transition',
    active
      ? 'bg-(--app-tint-primary-solid) text-(--app-tint-primary-on-solid)'
      : quietRail
        ? 'text-fg group-hover:bg-row-hover'
        : 'bg-(--tint-tile) text-(--tint-fg) group-hover:ring-1 group-hover:ring-gold',
  )

function NavEntry({ item, collapsed, quietRail, onNavigate }: { item: NavItem; collapsed: boolean; quietRail: boolean; onNavigate?: () => void }) {
  const Icon = item.icon
  const tint = accentOf(item)
  return (
    <li className={navTintClass[tint]} data-accent={tint}>
      <NavLink
        to={item.path}
        end={item.path === '/'}
        onClick={onNavigate}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) => entryClass(isActive, collapsed)}
      >
        {({ isActive }) => (
          <>
            <span aria-hidden="true" className={tileClass(isActive, quietRail)}>
              {Icon ? <Icon className="size-[1.125rem]" /> : <span className="text-xs font-semibold">{item.label.charAt(0)}</span>}
            </span>
            <span className={collapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
          </>
        )}
      </NavLink>
    </li>
  )
}

export function SidebarNav({ groups, collapsed = false, scrollable = true, quietRail = false, onNavigate }: SidebarNavProps) {
  const idPrefix = useId()
  const [closed, toggleSection] = useClosedSections()
  return (
    // overflow-x stays hidden and the scrollbar thin, so a long list never squeezes the rail's icons.
    <nav
      aria-label={LAYOUT_TEXT.mainNav}
      className={cn('scrollbar-thin space-y-4 py-3', scrollable && 'flex-1 overflow-x-hidden overflow-y-auto', collapsed ? 'px-0' : 'px-3')}
    >
      {groups.map((group, index) => {
        const labelId = `${idPrefix}-${group.section}`
        const listId = `${labelId}-list`
        // The rail shows every entry: folded sections would hide icons with no way to unfold.
        const open = collapsed || !closed.has(group.section)
        return (
          <div key={group.section}>
            {collapsed ? (
              <>
                {index > 0 && <div aria-hidden="true" className="mx-auto mb-4 h-px w-8 bg-border" />}
                <span id={labelId} className="sr-only">
                  {group.label}
                </span>
              </>
            ) : (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => toggleSection(group.section)}
                className="mb-1 flex h-7 w-full items-center justify-between rounded-sm px-2.5 text-xs font-medium text-fg-muted transition-colors hover:text-fg"
              >
                <span id={labelId}>{group.label}</span>
                <ChevronDownIcon aria-hidden="true" className={cn('size-4 transition-transform', !open && '-rotate-90')} />
              </button>
            )}
            <ul id={listId} aria-labelledby={labelId} hidden={!open} className="space-y-1">
              {group.items.map((item) => (
                <NavEntry key={item.path} item={item} collapsed={collapsed} quietRail={quietRail} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}
