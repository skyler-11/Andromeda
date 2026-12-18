import {
  ArchiveBoxIcon,
  BellAlertIcon,
  ChartBarIcon,
  ChevronDownIcon,
  CircleStackIcon,
  ClipboardDocumentListIcon,
  ExclamationTriangleIcon,
  HeartIcon,
  Squares2X2Icon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline'
import { useId, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { hasRole } from '@/platform/auth/roles'
import type { NavItem } from '@/platform/registry/registry'
import { SYSTEM_TEXT } from '@/platform/system/system.messages'
import { SYSTEM_TABS, systemTabSearch, type SystemTab } from '@/platform/system/system.tabs'
import { cn } from '@/platform/ui'

import { CONTROL_CENTER_TEXT as TEXT } from './controlCenter.messages'

type Props = { sections: readonly NavItem[]; onNavigate?: () => void }

const linkClass = (active: boolean) => cn(
  'flex min-h-9 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium',
  active ? 'bg-accent-quiet text-accent' : 'text-fg-muted hover:bg-row-hover hover:text-fg',
)

const SYSTEM_ICONS: Record<SystemTab, typeof Squares2X2Icon> = {
  overview: Squares2X2Icon,
  health: HeartIcon,
  maintenance: WrenchScrewdriverIcon,
  alerts: BellAlertIcon,
  performance: ChartBarIcon,
  errors: ExclamationTriangleIcon,
  logs: ClipboardDocumentListIcon,
  backups: ArchiveBoxIcon,
  retention: CircleStackIcon,
}

export function ControlCenterNav({ sections, onNavigate }: Props) {
  const user = useCurrentUser()
  const { pathname, search, key } = useLocation()
  const currentPath = pathname.replace(/\/+$/, '') || '/'
  const visible = sections.filter((section) => !section.minRole || hasRole(user.role, section.minRole))
  const system = visible.find((section) => section.path === '/admin/system')
  const selectedTab = new URLSearchParams(search).get('tab')
  const selected = SYSTEM_TABS.find((tab) => tab === selectedTab) ?? 'overview'
  const systemId = useId()
  const [disclosure, setDisclosure] = useState({ key, open: currentPath === system?.path })
  if (disclosure.key !== key) {
    setDisclosure({ key, open: currentPath === system?.path || disclosure.open })
  }

  return (
    <nav aria-label={TEXT.navigation} className="space-y-1 px-3 py-4">
      <p className="px-3 pb-2 text-xs font-semibold tracking-wide text-fg-muted uppercase">{TEXT.title}</p>
      <NavLink to="/admin" end onClick={onNavigate} className={({ isActive }) => linkClass(isActive)}>
        <Squares2X2Icon aria-hidden="true" className="size-4 shrink-0" />
        {TEXT.overview}
      </NavLink>
      {visible.map((section) => {
        const Icon = section.icon
        if (section === system) {
          return (
            <div key={section.path} className="pt-2">
              <button
                type="button"
                aria-expanded={disclosure.open}
                aria-controls={systemId}
                onClick={() => setDisclosure({ key, open: !disclosure.open })}
                className={cn(linkClass(false), 'w-full text-left')}
              >
                {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
                <span className="flex-1">{section.label}</span>
                <ChevronDownIcon aria-hidden="true" className={cn('size-4 transition-transform', disclosure.open && 'rotate-180')} />
              </button>
              <ul id={systemId} hidden={!disclosure.open} className="space-y-0.5 pl-3">
                {SYSTEM_TABS.map((tab) => {
                  const active = currentPath === section.path && selected === tab
                  const TabIcon = SYSTEM_ICONS[tab]
                  return (
                    <li key={tab}>
                      <Link
                        to={tab === 'overview' ? section.path : `${section.path}${systemTabSearch(tab)}`}
                        onClick={onNavigate}
                        aria-label={tab === 'overview' ? TEXT.systemOverview : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={linkClass(active)}
                      >
                        <TabIcon aria-hidden="true" className="size-4 shrink-0" />
                        {SYSTEM_TEXT.tabs[tab]}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        }
        return (
          <NavLink key={section.path} to={section.path} onClick={onNavigate} className={({ isActive }) => linkClass(isActive)}>
            {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
            {section.label}
          </NavLink>
        )
      })}
    </nav>
  )
}
