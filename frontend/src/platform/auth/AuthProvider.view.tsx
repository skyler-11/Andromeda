import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'

import { Loading, StartupError } from '@/platform/pages/pages.view'

import { AuthContext, useAuth, useAuthSession } from './auth.hook'
import { ChangePasswordPage } from './ChangePassword.view'

export function AuthProvider({ children }: { children: ReactNode }) {
  const auth = useAuthSession()
  return <AuthContext value={auth}>{children}</AuthContext>
}

/** Route guard: signed-out users go to /login; a pending password change blocks everything else. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { state } = useAuth()
  const location = useLocation()
  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <StartupError message={state.error.message} />
  if (state.status === 'signedOut') {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }
  if (state.user.mustChangePassword) return <ChangePasswordPage forced />
  return children
}
