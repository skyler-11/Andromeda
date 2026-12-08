import { useId } from 'react'
import { NavLink } from 'react-router'

import { cn } from '@/platform/ui'

import { LAYOUT_TEXT } from './layout.messages'
import type { NavGroup } from './nav'

type SidebarNavProps = {
  groups: readonly NavGroup[]
  /** Icon-only rail; labels stay available to screen readers and as tooltips. */
  collapsed?: boolean
  onNavigate?: () => void
}

const linkClass = (collapsed: boolean) => ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 rounded-md py-2 text-sm font-medium',
    collapsed ? 'justify-center px-2' : 'px-3',
    isActive ? 'bg-selected font-semibold text-on-selected' : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  )

export function SidebarNav({ groups, collapsed = false, onNavigate }: SidebarNavProps) {
  const idPrefix = useId()
  return (
    <nav aria-label={LAYOUT_TEXT.mainNav} className="flex-1 space-y-4 overflow-y-auto p-2">
      {groups.map((group) => {
        const labelId = `${idPrefix}-${group.section}`
        return (
          <div key={group.section}>
            <p id={labelId} className={collapsed ? 'sr-only' : 'px-3 pb-1 text-xs font-semibold tracking-wide text-fg-muted uppercase'}>
              {group.label}
            </p>
            <ul aria-labelledby={labelId} className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      end={item.path === '/'}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      className={linkClass(collapsed)}
                    >
                      {Icon ? (
                        <Icon className="size-5 shrink-0" />
                      ) : (
                        collapsed && (
                          <span aria-hidden="true" className="flex size-5 items-center justify-center font-semibold">
                            {item.label.charAt(0)}
                          </span>
                        )
                      )}
                      <span className={collapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}
