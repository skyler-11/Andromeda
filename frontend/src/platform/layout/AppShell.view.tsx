import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import { Bars3Icon, ChevronDoubleLeftIcon, ChevronDoubleRightIcon, XMarkIcon } from '@heroicons/react/20/solid'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { hasRole } from '@/platform/auth/roles'
import { PageErrorBoundary } from '@/platform/errors/PageErrorBoundary.view'
import { MaintenanceBanner } from '@/platform/maintenance/Maintenance.view'
import { usePreferences } from '@/platform/preferences/preferences.hook'
import type { NavItem } from '@/platform/registry/registry'
import { BrandMark, cn, IconButton, PAGE_GUTTERS, PAGE_WIDTH, ThemeToggle } from '@/platform/ui'

import { useDocumentTitle } from './documentTitle.hook'
import { useSidebarCollapsed } from './layout.hook'
import { LAYOUT_TEXT } from './layout.messages'
import { navGroupsFor, navItemFor, type NavGroup } from './nav'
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

/** One content width for the page, its header and the top bar's navigation, so edges line up. */
const CONTENT = cn(PAGE_WIDTH, PAGE_GUTTERS)

function Version({ version }: { version?: string }) {
  if (!version) return null
  return <span className="truncate text-xs text-fg-muted tabular-nums">{LAYOUT_TEXT.version(version)}</span>
}

function HomeLink({ appName }: { appName: string }) {
  return (
    <Link to="/" className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-sm py-1 pr-1">
      {/* A light ring separates the navy mark from the bar's navy end. */}
      <BrandMark name={appName} size="sm" className="ring-1 ring-white/30" />
      <span className="truncate font-display text-[0.9375rem] font-semibold text-fg">{appName}</span>
    </Link>
  )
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
      <DialogBackdrop transition className="fixed inset-0 backdrop-scrim motion-fade" />
      <DialogPanel
        transition
        className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface text-fg shadow-float motion-drawer"
      >
        <div className="flex h-14 items-center justify-between gap-2 border-b border-border px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark name={appName} size="sm" />
            <DialogTitle className="truncate text-sm font-semibold">{appName}</DialogTitle>
          </div>
          <IconButton icon={XMarkIcon} label={LAYOUT_TEXT.closeNav} size="sm" tooltipPlacement="bottom" onClick={onClose} />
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
 * Signed-in layout: one 56px top bar in the brand gradient with white text (brand, the navigation
 * when the user chose the top layout, then Personalize and the account menu), and the page at full
 * width with gutters, capped at 1920px. Navigation is a collapsible left sidebar by default; small
 * screens use a drawer.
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
  // Every page with a nav entry is titled after it; a page's own useDocumentTitle wins.
  useDocumentTitle(navItemFor(nav, location.pathname)?.label, { fallback: true })

  return (
    <div className="min-h-screen text-fg">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-sm focus:bg-surface-raised focus:px-3 focus:py-2 focus:shadow-float"
      >
        {LAYOUT_TEXT.skipToContent}
      </a>
      <header className="topbar sticky top-0 z-30">
        <div className={cn('flex h-14 items-center gap-2', top ? CONTENT : 'px-3 sm:px-4')}>
          {/* The wrapper, not the button, is hidden: the tooltip's wrapper would otherwise keep a gap. */}
          <div className="-ml-1 lg:hidden">
            <IconButton
              icon={Bars3Icon}
              label={LAYOUT_TEXT.openNav}
              size="sm"
              tooltipPlacement="bottom"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
            />
          </div>
          <HomeLink appName={appName} />
          {top && (
            <div className="ml-4 hidden min-w-0 flex-1 lg:block">
              <TopNav groups={groups} />
            </div>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {personalize ?? <ThemeToggle />}
            {account}
          </div>
        </div>
      </header>
      <MobileDrawer appName={appName} version={version} groups={groups} open={drawerOpen} onClose={closeDrawer} />
      {/* The sidebar sits in the page's flow and sticks below the top bar at the window's full
          height (it scrolls by itself), so it never stops short of the bottom on long pages. */}
      <div className="lg:flex">
        {!top && (
          // The column stretches with the page (surface and hairline reach the bottom of any page);
          // the panel inside sticks below the top bar at the window's height, with its own scroll
          // and the footer pinned to the bottom.
          <div className={cn('hidden shrink-0 border-r border-border bg-surface transition-[width] lg:block', collapsed ? 'w-16' : 'w-60')}>
            <aside
              data-sidebar=""
              className="sticky top-14 z-20 flex h-[calc(100dvh-3.5rem)] flex-col"
            >
              <SidebarNav groups={groups} collapsed={collapsed} />
              <div className={cn('flex h-12 shrink-0 items-center gap-2 border-t border-border', collapsed ? 'justify-center' : 'justify-between pr-2 pl-5')}>
                {!collapsed && <Version version={version} />}
                <IconButton
                  icon={collapsed ? ChevronDoubleRightIcon : ChevronDoubleLeftIcon}
                  label={collapsed ? LAYOUT_TEXT.expandNav : LAYOUT_TEXT.collapseNav}
                  onClick={toggleCollapsed}
                  size="sm"
                />
              </div>
            </aside>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <MaintenanceBanner linkToSystem={hasRole(user.role, 'SUPER_ADMIN')} contentClassName={CONTENT} />
          <main id="main" tabIndex={-1} className={cn(CONTENT, 'pt-[calc(var(--spacing-section)+8px)] pb-16 focus-visible:outline-none')}>
            {/* Keyed by path so each page fades in when the route changes. */}
            <div key={location.pathname} className="animate-page-in">
              <PageErrorBoundary resetKey={location.pathname}>
                <Outlet />
              </PageErrorBoundary>
            </div>
          </main>
          {top && version && (
            <footer className={cn(CONTENT, 'pb-6')}>
              <Version version={version} />
            </footer>
          )}
        </div>
      </div>
    </div>
  )
}
