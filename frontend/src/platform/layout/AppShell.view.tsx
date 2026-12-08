import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import { Bars3Icon, ChevronDoubleLeftIcon, ChevronDoubleRightIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { PageErrorBoundary } from '@/platform/errors/PageErrorBoundary.view'
import type { NavItem } from '@/platform/registry/registry'
import { cn, IconButton, ThemeToggle } from '@/platform/ui'

import { useSidebarCollapsed } from './layout.hook'
import { LAYOUT_TEXT } from './layout.messages'
import { navGroupsFor, type NavGroup } from './nav'
import { SidebarNav } from './SidebarNav.view'

type AppShellProps = {
  appName: string
  /** All entries (platform, modules, features); filtered here by the signed-in user's role. */
  nav: readonly NavItem[]
  account?: ReactNode
}

// Matches Tailwind's `lg` breakpoint, where the drawer gives way to the fixed sidebar.
const DESKTOP_QUERY = '(min-width: 64rem)'

function MobileDrawer({ appName, groups, open, onClose }: { appName: string; groups: NavGroup[]; open: boolean; onClose: () => void }) {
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
      <DialogBackdrop className="fixed inset-0 bg-neutral-950/60" />
      <DialogPanel className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface text-fg shadow-xl">
        <div className="flex h-14 items-center justify-between gap-2 border-b border-border px-4">
          <DialogTitle className="truncate font-semibold">{appName}</DialogTitle>
          <IconButton icon={XMarkIcon} label={LAYOUT_TEXT.closeNav} onClick={onClose} />
        </div>
        <SidebarNav groups={groups} onNavigate={onClose} />
      </DialogPanel>
    </Dialog>
  )
}

/** Signed-in layout: top bar, collapsible left sidebar (drawer on small screens) and the page. */
export function AppShell({ appName, nav, account }: AppShellProps) {
  const user = useCurrentUser()
  const location = useLocation()
  const groups = useMemo(() => navGroupsFor(nav, user.role), [nav, user.role])
  const [collapsed, toggleCollapsed] = useSidebarCollapsed()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  return (
    <div className="min-h-screen bg-canvas text-fg">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-lg"
      >
        {LAYOUT_TEXT.skipToContent}
      </a>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-surface px-3 sm:px-4">
        <IconButton
          icon={Bars3Icon}
          label={LAYOUT_TEXT.openNav}
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
          className="lg:hidden"
        />
        <Link to="/" className="truncate rounded px-1 text-lg font-semibold">
          {appName}
        </Link>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {account}
        </div>
      </header>
      <div
        className={cn(
          'fixed top-14 bottom-0 left-0 z-20 hidden flex-col border-r border-border bg-surface lg:flex',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        <SidebarNav groups={groups} collapsed={collapsed} />
        <div className={cn('flex border-t border-border p-2', collapsed ? 'justify-center' : 'justify-end')}>
          <IconButton
            icon={collapsed ? ChevronDoubleRightIcon : ChevronDoubleLeftIcon}
            label={collapsed ? LAYOUT_TEXT.expandNav : LAYOUT_TEXT.collapseNav}
            onClick={toggleCollapsed}
            size="sm"
          />
        </div>
      </div>
      <MobileDrawer appName={appName} groups={groups} open={drawerOpen} onClose={closeDrawer} />
      <div className={collapsed ? 'lg:pl-16' : 'lg:pl-64'}>
        <main id="main" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-6 focus-visible:outline-none sm:px-6 lg:px-8">
          <PageErrorBoundary resetKey={location.pathname}>
            <Outlet />
          </PageErrorBoundary>
        </main>
      </div>
    </div>
  )
}
