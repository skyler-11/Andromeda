import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { ApiError, onSessionEnded, onSessionRefreshed } from '@/platform/api/client'

import * as authApi from './auth.api'
import type { CurrentUser } from './auth.api'
import { openCrossTab, type CrossTab, type CrossTabMessage } from './crossTab'

/**
 * How the last session ended, so sign-in can decide whether to return to the previous page and
 * what to say: `none` (never signed in, e.g. opening a link), `ended` (expired or revoked; `userId`
 * was signed in), `explicit` (the user signed out, so nothing is remembered for whoever signs in
 * next), `other-tab` (the user signed out in another tab) or `switched` (another account signed in
 * in another tab; this tab is adopting it and starts again at Home).
 */
export type SignedOutReason =
  | { reason: 'none' }
  | { reason: 'ended'; userId?: number }
  | { reason: 'explicit' }
  | { reason: 'other-tab' }
  | { reason: 'switched' }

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

/** The same user with the deadlines of a session the server just reported. */
function withSession(state: AuthState, userId: number, session: CurrentUser['session']): AuthState {
  if (state.status !== 'signedIn' || state.user.id !== userId) return state
  return { status: 'signedIn', user: { ...state.user, session } }
}

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

export type AuthSession = {
  auth: Auth
  /** End the session here as if the server had (`ended`), e.g. when its deadline passes. */
  endSession: () => void
}

/**
 * Session state backing AuthProvider: loads `/auth/me` once, follows server sign-outs and refreshes,
 * and, given the app's key, keeps the app's other tabs in this browser in step (see crossTab.ts).
 */
export function useAuthSession(appKey?: string): AuthSession {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const stateRef = useRef(state)
  const crossTab = useRef<CrossTab | null>(null)
  const refreshController = useRef<AbortController | null>(null)
  const cancelRefresh = useCallback(() => {
    refreshController.current?.abort()
    refreshController.current = null
  }, [])
  const tell = useCallback((message: CrossTabMessage) => crossTab.current?.post(message), [])

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    let active = true
    authApi
      .fetchCurrentUser()
      .then((user) => active && setState({ status: 'signedIn', user }))
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof ApiError && error.status === 401) setState({ status: 'signedOut', reason: 'none' })
        else setState({ status: 'error', error: asError(error) })
      })
    const unsubscribeEnded = onSessionEnded(() => {
      cancelRefresh()
      setState(ended)
    })
    // Any successful refresh here, automatic (an expired access token) or "Stay signed in", moves
    // the idle deadline: keep it current here and in the other tabs.
    const unsubscribeRefreshed = onSessionRefreshed((user) => {
      setState((current) => withSession(current, user.id, user.session))
      tell({ type: 'refreshed', userId: user.id, session: user.session })
    })
    return () => {
      active = false
      unsubscribeEnded()
      unsubscribeRefreshed()
      cancelRefresh()
    }
  }, [cancelRefresh, tell])

  /** Load `/auth/me` and replace the state with it; `onUnauthorized` decides the state on a 401. */
  const loadUser = useCallback(
    async (onUnauthorized: (previous: AuthState) => AuthState, onOtherError?: (previous: AuthState, error: Error) => AuthState) => {
      cancelRefresh()
      const controller = new AbortController()
      refreshController.current = controller
      try {
        const user = await authApi.fetchCurrentUser(controller.signal)
        if (!controller.signal.aborted) setState({ status: 'signedIn', user })
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) setState(onUnauthorized)
        else setState((previous) => (onOtherError ? onOtherError(previous, asError(error)) : { status: 'error', error: asError(error) }))
      } finally {
        if (refreshController.current === controller) refreshController.current = null
      }
    },
    [cancelRefresh],
  )

  const refreshUser = useCallback(() => loadUser(ended), [loadUser])

  // Another tab signed in: this tab shares its cookies, so it adopts that session. If it fails, it
  // simply stays signed out: the other tab's session is not this tab's to report on.
  const adoptOtherTab = useCallback(
    () => loadUser(() => ({ status: 'signedOut', reason: 'none' }), () => ({ status: 'signedOut', reason: 'none' })),
    [loadUser],
  )

  useEffect(() => {
    if (!appKey) return
    const channel = openCrossTab(appKey)
    crossTab.current = channel
    const unsubscribe = channel.subscribe((message) => {
      const current = stateRef.current
      if (message.type === 'refreshed') {
        setState((latest) => withSession(latest, message.userId, message.session))
      } else if (message.type === 'signed-out') {
        if (current.status === 'signedIn' || (current.status === 'signedOut' && current.reason === 'switched')) {
          cancelRefresh()
          setState({ status: 'signedOut', reason: 'other-tab' })
        }
      } else if (current.status === 'signedIn' && current.user.id === message.userId) {
        // The same account signed in again elsewhere: the shared cookies now belong to that
        // session, so take its deadlines.
        void refreshUser()
      } else if (current.status === 'signedIn') {
        // A different account: drop this one first, so nothing of it (including the query cache,
        // which is per user) survives, then adopt the new one starting at Home.
        cancelRefresh()
        setState({ status: 'signedOut', reason: 'switched' })
        void adoptOtherTab()
      } else if (current.status === 'signedOut') {
        void adoptOtherTab()
      }
    })
    return () => {
      unsubscribe()
      channel.close()
      if (crossTab.current === channel) crossTab.current = null
    }
  }, [appKey, adoptOtherTab, cancelRefresh, refreshUser])

  const signIn = useCallback(async (username: string, password: string) => {
    const user = await authApi.signIn(username, password)
    cancelRefresh()
    setState({ status: 'signedIn', user })
    tell({ type: 'signed-in', userId: user.id })
  }, [cancelRefresh, tell])

  const signOut = useCallback(async () => {
    cancelRefresh()
    try {
      await authApi.signOut()
    } finally {
      setState({ status: 'signedOut', reason: 'explicit' })
      tell({ type: 'signed-out' })
    }
  }, [cancelRefresh, tell])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const user = await authApi.changePassword(currentPassword, newPassword)
    cancelRefresh()
    setState({ status: 'signedIn', user })
    tell({ type: 'refreshed', userId: user.id, session: user.session })
  }, [cancelRefresh, tell])

  const replaceUser = useCallback((user: CurrentUser) => {
    cancelRefresh()
    setState({ status: 'signedIn', user })
  }, [cancelRefresh])

  const endSession = useCallback(() => {
    cancelRefresh()
    setState(ended)
  }, [cancelRefresh])

  const auth = useMemo(
    () => ({ state, signIn, signOut, changePassword, refreshUser, replaceUser }),
    [state, signIn, signOut, changePassword, refreshUser, replaceUser],
  )
  return useMemo(() => ({ auth, endSession }), [auth, endSession])
}

