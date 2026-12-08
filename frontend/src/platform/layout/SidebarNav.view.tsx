import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { useId } from 'react'
import { NavLink } from 'react-router'

import type { NavItem } from '@/platform/registry/registry'
import { cn, tintClass } from '@/platform/ui'

import { useClosedSections } from './layout.hook'
import { LAYOUT_TEXT } from './layout.messages'
import { accentOf, type NavGroup } from './nav'

type SidebarNavProps = {
  groups: readonly NavGroup[]
  /** Icon-only rail; labels stay available to screen readers and as tooltips. */
  collapsed?: boolean
  onNavigate?: () => void
}

const tileClass = 'inline-flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors'

function NavEntry({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const Icon = item.icon
  return (
    <li className={tintClass[accentOf(item)]} data-accent={accentOf(item)}>
      <NavLink
        to={item.path}
        end={item.path === '/'}
        onClick={onNavigate}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) =>
          cn(
            'group relative flex items-center gap-3 rounded-xl p-1.5 text-sm font-medium transition-colors',
            collapsed ? 'justify-center' : 'pr-3',
            isActive
              ? 'bg-(--tint-soft) font-semibold text-fg before:absolute before:inset-y-2 before:-left-2 before:w-1 before:rounded-full before:bg-(--tint-fg)'
              : 'text-fg-muted hover:bg-surface-muted/70 hover:text-fg',
          )
        }
      >
        {({ isActive }) => (
          <>
            <span
              aria-hidden="true"
              className={cn(
                tileClass,
                isActive ? 'bg-(--tint-solid) text-(--tint-on-solid) elevate-sm' : 'bg-(--tint-tile) text-(--tint-fg)',
              )}
            >
              {Icon ? <Icon className="size-5" /> : <span className="font-semibold">{item.label.charAt(0)}</span>}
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
    <nav aria-label={LAYOUT_TEXT.mainNav} className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {groups.map((group) => {
        const labelId = `${idPrefix}-${group.section}`
        const listId = `${labelId}-list`
        // The rail shows every entry: folded sections would hide icons with no way to unfold.
        const open = collapsed || !closed.has(group.section)
        return (
          <div key={group.section}>
            {collapsed ? (
              <span id={labelId} className="sr-only">
                {group.label}
              </span>
            ) : (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => toggleSection(group.section)}
                className="mb-1.5 flex w-full items-center justify-between rounded-lg px-2 py-1 text-[0.7rem] font-semibold tracking-wider text-fg-muted uppercase transition-colors hover:text-fg"
              >
                <span id={labelId}>{group.label}</span>
                <ChevronDownIcon aria-hidden="true" className={cn('size-4 transition-transform', !open && '-rotate-90')} />
              </button>
            )}
            {(
              <ul id={listId} aria-labelledby={labelId} hidden={!open} className="space-y-1">
                {group.items.map((item) => (
                  <NavEntry key={item.path} item={item} collapsed={collapsed} onNavigate={onNavigate} />
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </nav>
  )
}
