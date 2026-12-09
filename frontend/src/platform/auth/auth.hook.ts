import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { ApiError, onSessionEnded } from '@/platform/api/client'

import * as authApi from './auth.api'
import type { CurrentUser } from './auth.api'

/**
 * How the last session ended, so sign-in can decide whether to return to the previous page:
 * `none` (never signed in, e.g. opening a link), `ended` (expired or revoked; `userId` was signed in)
 * or `explicit` (the user signed out, so nothing is remembered for whoever signs in next).
 */
export type SignedOutReason = { reason: 'none' } | { reason: 'ended'; userId?: number } | { reason: 'explicit' }

export type AuthState =
  | { status: 'loading' }
  | ({ status: 'signedOut' } & SignedOutReason)
  | { status: 'signedIn'; user: CurrentUser }
  | { status: 'error'; error: Error }

/** The signed-out state after a session ended on its own, remembering who it belonged to. */
function ended(previous: AuthState): AuthState {
  return { status: 'signedOut', reason: 'ended', userId: previous.status === 'signedIn' ? previous.user.id : undefined }
}

export type Auth = {
  state: AuthState
  signIn: (username: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  refreshUser: () => Promise<void>
  /** Adopt a user the server just returned, e.g. after saving preferences. */
  replaceUser: (user: CurrentUser) => void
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
  const refreshController = useRef<AbortController | null>(null)
  const cancelRefresh = useCallback(() => {
    refreshController.current?.abort()
    refreshController.current = null
  }, [])

  useEffect(() => {
    let active = true
    authApi
      .fetchCurrentUser()
      .then((user) => active && setState({ status: 'signedIn', user }))
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof ApiError && error.status === 401) setState({ status: 'signedOut', reason: 'none' })
        else setState({ status: 'error', error: error instanceof Error ? error : new Error(String(error)) })
      })
    const unsubscribe = onSessionEnded(() => {
      cancelRefresh()
      setState(ended)
    })
    return () => {
      active = false
      unsubscribe()
      cancelRefresh()
    }
  }, [cancelRefresh])

  const signIn = useCallback(async (username: string, password: string) => {
    const user = await authApi.signIn(username, password)
    cancelRefresh()
    setState({ status: 'signedIn', user })
  }, [cancelRefresh])

  const signOut = useCallback(async () => {
    cancelRefresh()
    try {
      await authApi.signOut()
    } finally {
      setState({ status: 'signedOut', reason: 'explicit' })
    }
  }, [cancelRefresh])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const user = await authApi.changePassword(currentPassword, newPassword)
    cancelRefresh()
    setState({ status: 'signedIn', user })
  }, [cancelRefresh])

  const refreshUser = useCallback(async () => {
    cancelRefresh()
    const controller = new AbortController()
    refreshController.current = controller
    try {
      const user = await authApi.fetchCurrentUser(controller.signal)
      if (!controller.signal.aborted) setState({ status: 'signedIn', user })
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof ApiError && error.status === 401) setState(ended)
      else setState({ status: 'error', error: error instanceof Error ? error : new Error(String(error)) })
    } finally {
      if (refreshController.current === controller) refreshController.current = null
    }
  }, [cancelRefresh])

  const replaceUser = useCallback((user: CurrentUser) => {
    cancelRefresh()
    setState({ status: 'signedIn', user })
  }, [cancelRefresh])

  return useMemo(
    () => ({ state, signIn, signOut, changePassword, refreshUser, replaceUser }),
    [state, signIn, signOut, changePassword, refreshUser, replaceUser],
  )
}
