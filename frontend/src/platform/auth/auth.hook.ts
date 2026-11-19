import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

import { ApiError, onSessionEnded } from '@/platform/api/client'

import * as authApi from './auth.api'
import type { CurrentUser } from './auth.api'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: CurrentUser }
  | { status: 'error'; error: Error }

export type Auth = {
  state: AuthState
  signIn: (username: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
}

export const AuthContext = createContext<Auth | undefined>(undefined)

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside AuthProvider')
  return auth
}

/** Signed-in user, for views rendered behind the route guard. */
export function useCurrentUser(): CurrentUser {
  const { state } = useAuth()
  if (state.status !== 'signedIn') throw new Error('useCurrentUser requires a signed-in user')
  return state.user
}

/** Session state backing AuthProvider: loads `/auth/me` once and follows server sign-outs. */
export function useAuthSession(): Auth {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    let active = true
    authApi
      .fetchCurrentUser()
      .then((user) => active && setState({ status: 'signedIn', user }))
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof ApiError && error.status === 401) setState({ status: 'signedOut' })
        else setState({ status: 'error', error: error instanceof Error ? error : new Error(String(error)) })
      })
    const unsubscribe = onSessionEnded(() => setState({ status: 'signedOut' }))
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (username: string, password: string) => {
    setState({ status: 'signedIn', user: await authApi.signIn(username, password) })
  }, [])

  const signOut = useCallback(async () => {
    try {
      await authApi.signOut()
    } finally {
      setState({ status: 'signedOut' })
    }
  }, [])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    setState({ status: 'signedIn', user: await authApi.changePassword(currentPassword, newPassword) })
  }, [])

  return useMemo(
    () => ({ state, signIn, signOut, changePassword }),
    [state, signIn, signOut, changePassword],
  )
}
