import type { ReactNode } from 'react'
import { NavLink, Outlet } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import type { NavItem } from '@/platform/registry/registry'
import { canManageUsers } from '@/platform/users/users.hook'

type AppShellProps = {
  appName: string
  nav: NavItem[]
  account?: ReactNode
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm font-medium ${
    isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`

export function AppShell({ appName, nav, account }: AppShellProps) {
  const user = useCurrentUser()
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 px-4 py-3">
          <span className="text-lg font-semibold">{appName}</span>
          <nav aria-label="Main" className="flex flex-wrap gap-1">
            <NavLink to="/" end className={linkClass}>
              Home
            </NavLink>
            {canManageUsers(user.role) && (
              <NavLink to="/admin/users" className={linkClass}>
                Users
              </NavLink>
            )}
            {nav.map((item) => (
              <NavLink key={item.path} to={item.path} className={linkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          {account}
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
