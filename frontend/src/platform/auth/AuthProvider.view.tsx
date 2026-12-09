import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'

import { ForbiddenPage } from '@/platform/errors/ErrorPage.view'
import { useMaintenance } from '@/platform/maintenance/maintenance.hook'
import { MaintenancePage } from '@/platform/maintenance/Maintenance.view'
import { Loading, StartupError } from '@/platform/pages/pages.view'

import type { Role } from './auth.api'
import { AuthContext, useAuth, useAuthSession, useCurrentUser } from './auth.hook'
import { ChangePasswordPage } from './ChangePassword.view'
import { hasRole } from './roles'

export function AuthProvider({ children }: { children: ReactNode }) {
  const auth = useAuthSession()
  return <AuthContext value={auth}>{children}</AuthContext>
}

type RequireAuthProps = {
  children: ReactNode
  appName?: string
  /**
   * An app's public landing page, if it has one: where a signed-out visit to exactly `/` and a
   * deliberate sign-out go. Unset, both go to sign-in. Deep links always go to sign-in, remembering
   * the page.
   */
  signedOutHome?: string
}

/** Route guard: signed-out users go to /login; a pending password change blocks everything else. */
export function RequireAuth({ children, appName, signedOutHome }: RequireAuthProps) {
  const { state } = useAuth()
  const { info: maintenance } = useMaintenance()
  const location = useLocation()
  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <StartupError error={state.error} />
  if (state.status === 'signedOut') {
    // After a deliberate sign-out the next person starts at Home; otherwise remember the page
    // and whose it was, so only that user returns to it (see SignInPage).
    if (state.reason === 'explicit') return <Navigate to={signedOutHome ?? '/login'} replace />
    // Home itself is not worth remembering: with a landing page, it is the signed-out front door.
    if (signedOutHome && location.pathname === '/' && !location.search && !location.hash) return <Navigate to={signedOutHome} replace />
    const from = `${location.pathname}${location.search}`
    const userId = state.reason === 'ended' ? state.userId : undefined
    return <Navigate to="/login" replace state={{ from, userId }} />
  }
  // Administrators keep working during maintenance; the server refuses everyone else anyway.
  if (maintenance.enabled && !hasRole(state.user.role, 'ADMIN')) return <MaintenancePage appName={appName ?? ''} />
  if (state.user.mustChangePassword) return <ChangePasswordPage forced appName={appName} />
  return children
}

/**
 * Shows the 403 page to signed-in users below `minRole`. Navigation only: the server enforces
 * permissions, and a role change mid-session re-renders this guard with the refreshed user.
 */
export function RequireRole({ minRole, children }: { minRole: Role; children: ReactNode }) {
  const user = useCurrentUser()
  return hasRole(user.role, minRole) ? children : <ForbiddenPage />
}
