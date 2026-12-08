import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import { Bars3Icon, ChevronDoubleLeftIcon, ChevronDoubleRightIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { hasRole } from '@/platform/auth/roles'
import { PageErrorBoundary } from '@/platform/errors/PageErrorBoundary.view'
import { MaintenanceBanner } from '@/platform/maintenance/Maintenance.view'
import type { NavItem } from '@/platform/registry/registry'
import { BrandMark, cn, IconButton, ThemeToggle } from '@/platform/ui'

import { useScrolled, useSidebarCollapsed } from './layout.hook'
import { LAYOUT_TEXT } from './layout.messages'
import { navGroupsFor, type NavGroup } from './nav'
import { SidebarNav } from './SidebarNav.view'

type AppShellProps = {
  appName: string
  /** All entries (platform, modules, features); filtered here by the signed-in user's role. */
  nav: readonly NavItem[]
  account?: ReactNode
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
      <DialogPanel className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] animate-[page-in_220ms_ease-out_both] flex-col bg-surface text-fg elevate-2xl">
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

/** Signed-in layout: gradient top bar, collapsible left sidebar (drawer on small screens) and the page. */
export function AppShell({ appName, nav, account, version }: AppShellProps) {
  const user = useCurrentUser()
  const location = useLocation()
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
      <header
        className={cn(
          'sticky top-0 z-30 flex h-16 items-center gap-2 px-3 transition-shadow duration-200 sm:px-5',
          headerSurface,
          scrolled ? 'elevate-lg' : 'elevate-sm',
        )}
      >
        <IconButton
          icon={Bars3Icon}
          label={LAYOUT_TEXT.openNav}
          variant="inverse"
          tooltipPlacement="bottom"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
          className="lg:hidden"
        />
        <Link to="/" className="flex min-w-0 items-center gap-3 rounded-lg px-1 py-1">
          <BrandMark name={appName} size="sm" variant="glass" className="max-lg:hidden" />
          <span className="truncate text-lg font-semibold tracking-tight">{appName}</span>
        </Link>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle variant="inverse" />
          {account}
        </div>
      </header>
      <aside
        className={cn(
          'fixed top-16 bottom-0 left-0 z-20 hidden flex-col border-r border-border bg-surface/85 backdrop-blur-md transition-[width] duration-200 lg:flex',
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
      <MobileDrawer appName={appName} version={version} groups={groups} open={drawerOpen} onClose={closeDrawer} />
      <div className={cn('transition-[padding] duration-200', collapsed ? 'lg:pl-18' : 'lg:pl-64')}>
        <MaintenanceBanner linkToSystem={hasRole(user.role, 'SUPER_ADMIN')} />
        <main id="main" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-8 focus-visible:outline-none sm:px-6 lg:px-10">
          {/* Keyed by path so each page fades and slides in when the route changes. */}
          <div key={location.pathname} className="animate-page-in">
            <PageErrorBoundary resetKey={location.pathname}>
              <Outlet />
            </PageErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  )
}
