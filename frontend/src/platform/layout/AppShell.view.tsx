import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import { Bars3Icon, ChevronDoubleLeftIcon, ChevronDoubleRightIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { hasRole } from '@/platform/auth/roles'
import { PageErrorBoundary } from '@/platform/errors/PageErrorBoundary.view'
import { MaintenanceBanner } from '@/platform/maintenance/Maintenance.view'
import { usePreferences } from '@/platform/preferences/preferences.hook'
import type { NavItem } from '@/platform/registry/registry'
import { BrandMark, cn, IconButton, PAGE_GUTTERS, ThemeToggle } from '@/platform/ui'

import { useScrolled, useSidebarCollapsed } from './layout.hook'
import { LAYOUT_TEXT } from './layout.messages'
import { navGroupsFor, type NavGroup } from './nav'
import { SidebarNav } from './SidebarNav.view'
import { TopNav } from './TopNav.view'

type AppShellProps = {
  appName: string
  /** All entries (platform, modules, features); filtered here by the signed-in user's role. */
  nav: readonly NavItem[]
  account?: ReactNode
  /** Top-bar control for theme and accent; defaults to a plain theme toggle. */
  personalize?: ReactNode
  /** App version from `/meta`, shown in the sidebar footer. */
  version?: string
}

// Matches Tailwind's `lg` breakpoint, where the drawer gives way to the fixed sidebar.
const DESKTOP_QUERY = '(min-width: 64rem)'

// White text and icons on the brand gradient; the focus ring turns white there too.
const headerSurface = 'bg-linear-to-r from-(--app-header-from) to-(--app-header-to) text-on-header [--app-ring:var(--app-on-header)]'

function Version({ version }: { version?: string }) {
  if (!version) return null
  return <span className="truncate text-xs font-medium text-fg-muted">{LAYOUT_TEXT.version(version)}</span>
}

type DrawerProps = { appName: string; version?: string; groups: NavGroup[]; open: boolean; onClose: () => void }

function MobileDrawer({ appName, version, groups, open, onClose }: DrawerProps) {
  useEffect(() => {
    if (!open || typeof window.matchMedia !== 'function') return
    // A drawer left open while the window widens would keep the page inert behind it.
    const query = window.matchMedia(DESKTOP_QUERY)
    const onChange = (event: MediaQueryListEvent) => event.matches && onClose()
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [open, onClose])

  return (
    <Dialog open={open} onClose={onClose} className="relative z-50 lg:hidden">
      <DialogBackdrop className="fixed inset-0 animate-fade-in bg-neutral-950/50 backdrop-blur-sm" />
      <DialogPanel className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] animate-drawer-in flex-col bg-surface text-fg elevate-2xl">
        <div className={cn('flex h-16 items-center justify-between gap-2 px-4', headerSurface)}>
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark name={appName} size="sm" variant="glass" />
            <DialogTitle className="truncate font-semibold">{appName}</DialogTitle>
          </div>
          <IconButton icon={XMarkIcon} label={LAYOUT_TEXT.closeNav} variant="inverse" tooltipPlacement="bottom" onClick={onClose} />
        </div>
        <SidebarNav groups={groups} onNavigate={onClose} />
        <div className="border-t border-border px-5 py-3">
          <Version version={version} />
        </div>
      </DialogPanel>
    </Dialog>
  )
}

/**
 * Signed-in layout: gradient top bar and the page, with navigation as a collapsible left sidebar
 * (the default) or a bar under the header, as the user chose in Personalize. Small screens always
 * use a drawer.
 */
export function AppShell({ appName, nav, account, personalize, version }: AppShellProps) {
  const user = useCurrentUser()
  const location = useLocation()
  const { preferences } = usePreferences()
  const top = preferences.layout === 'top'
  const groups = useMemo(() => navGroupsFor(nav, user.role), [nav, user.role])
  const [collapsed, toggleCollapsed] = useSidebarCollapsed()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])
  const scrolled = useScrolled()

  return (
    <div className="min-h-screen text-fg">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:elevate-lg"
      >
        {LAYOUT_TEXT.skipToContent}
      </a>
      <div className={cn('sticky top-0 z-30 transition-shadow', scrolled ? 'elevate-lg' : 'elevate-sm')}>
        <header className={cn(PAGE_GUTTERS, headerSurface)}>
          {/* With the top bar, header, navigation and page share one centred column. */}
          <div className={cn('flex h-16 items-center gap-2', top && 'mx-auto max-w-7xl')}>
            <IconButton
              icon={Bars3Icon}
              label={LAYOUT_TEXT.openNav}
              variant="inverse"
              tooltipPlacement="bottom"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
              className="-ml-2 lg:hidden"
            />
            <Link to="/" className="flex min-w-0 items-center gap-3 rounded-lg px-1 py-1">
              <BrandMark name={appName} size="sm" variant="glass" className="max-lg:hidden" />
              <span className="truncate text-lg font-semibold tracking-tight">{appName}</span>
            </Link>
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              {personalize ?? <ThemeToggle variant="inverse" />}
              {account}
            </div>
          </div>
        </header>
        {top && (
          <div className={cn('hidden border-b border-border py-2 lg:block surface-glass', PAGE_GUTTERS)}>
            <div className="mx-auto max-w-7xl">
              <TopNav groups={groups} />
            </div>
          </div>
        )}
      </div>
      {!top && (
        <aside
          className={cn(
            'fixed top-16 bottom-0 left-0 z-20 hidden flex-col border-r border-border transition-[width] lg:flex surface-glass',
            collapsed ? 'w-18' : 'w-64',
          )}
        >
          <SidebarNav groups={groups} collapsed={collapsed} />
          <div className={cn('flex items-center gap-2 border-t border-border px-3 py-2', collapsed ? 'justify-center' : 'justify-between pl-5')}>
            {!collapsed && <Version version={version} />}
            <IconButton
              icon={collapsed ? ChevronDoubleRightIcon : ChevronDoubleLeftIcon}
              label={collapsed ? LAYOUT_TEXT.expandNav : LAYOUT_TEXT.collapseNav}
              onClick={toggleCollapsed}
              size="sm"
            />
          </div>
        </aside>
      )}
      <MobileDrawer appName={appName} version={version} groups={groups} open={drawerOpen} onClose={closeDrawer} />
      <div className={cn('transition-[padding]', !top && (collapsed ? 'lg:pl-18' : 'lg:pl-64'))}>
        <MaintenanceBanner linkToSystem={hasRole(user.role, 'SUPER_ADMIN')} />
        <main id="main" tabIndex={-1} className={cn('mx-auto max-w-7xl py-8 focus-visible:outline-none', PAGE_GUTTERS)}>
          {/* Keyed by path so each page fades and slides in when the route changes. */}
          <div key={location.pathname} className="animate-page-in">
            <PageErrorBoundary resetKey={location.pathname}>
              <Outlet />
            </PageErrorBoundary>
          </div>
        </main>
        {top && version && (
          <footer className={cn('mx-auto max-w-7xl pb-6', PAGE_GUTTERS)}>
            <Version version={version} />
          </footer>
        )}
      </div>
    </div>
  )
}
