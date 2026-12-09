import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { useId } from 'react'
import { NavLink } from 'react-router'

import type { NavItem } from '@/platform/registry/registry'
import { cn } from '@/platform/ui'

import { useClosedSections } from './layout.hook'
import { LAYOUT_TEXT } from './layout.messages'
import type { NavGroup } from './nav'

type SidebarNavProps = {
  groups: readonly NavGroup[]
  /** Icon-only rail; labels stay available to screen readers and as tooltips. */
  collapsed?: boolean
  onNavigate?: () => void
}

/** Neutral entries with monochrome icons; the active one gets an accent tint and a 2px accent bar. */
const entryClass = (active: boolean, collapsed: boolean) =>
  cn(
    'group relative flex h-9 items-center gap-2.5 rounded-md text-sm transition-colors',
    collapsed ? 'mx-auto w-10 justify-center' : 'px-2.5',
    active
      ? 'bg-accent-quiet font-semibold text-fg before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-action-edge'
      : 'font-medium text-fg-muted hover:bg-surface-muted hover:text-fg',
  )

function NavEntry({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const Icon = item.icon
  return (
    <li>
      <NavLink
        to={item.path}
        end={item.path === '/'}
        onClick={onNavigate}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) => entryClass(isActive, collapsed)}
      >
        {({ isActive }) => (
          <>
            <span aria-hidden="true" className={cn('inline-flex size-5 shrink-0 items-center justify-center', isActive && 'text-accent')}>
              {Icon ? <Icon className="size-5" /> : <span className="text-xs font-semibold">{item.label.charAt(0)}</span>}
            </span>
            <span className={collapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
          </>
        )}
      </NavLink>
    </li>
  )
}

export function SidebarNav({ groups, collapsed = false, onNavigate }: SidebarNavProps) {
  const idPrefix = useId()
  const [closed, toggleSection] = useClosedSections()
  return (
    // overflow-x stays hidden and the scrollbar thin, so a long list never squeezes the rail's icons.
    <nav
      aria-label={LAYOUT_TEXT.mainNav}
      className={cn('scrollbar-thin flex-1 space-y-4 overflow-x-hidden overflow-y-auto py-3', collapsed ? 'px-0' : 'px-3')}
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
            <ul id={listId} aria-labelledby={labelId} hidden={!open} className="space-y-0.5">
              {group.items.map((item) => (
                <NavEntry key={item.path} item={item} collapsed={collapsed} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}
