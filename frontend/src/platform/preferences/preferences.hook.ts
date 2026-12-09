import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { useAuth } from '@/platform/auth/auth.hook'
import { toastFailure } from '@/platform/auth/form'
import { useTheme, useToast } from '@/platform/ui'
import { applyAccent, resolveAccent, type DerivedAccent } from '@/platform/ui/theme/accent'
import { applyDensity, DEFAULT_DENSITY, saveStoredDensity } from '@/platform/ui/theme/density'
import { saveStoredAccent } from '@/platform/ui/theme/theme'

import { DEFAULT_PREFERENCES, savePreferences, type Preferences } from './preferences.api'
import { PREFERENCES_TEXT } from './preferences.messages'

export type PreferencesState = {
  preferences: Preferences
  /** The accent in use (null: the brand's), with any readability adjustment. */
  accent: DerivedAccent | null
  /** Apply at once and save to the account; reverted with a message if saving fails. */
  update: (patch: Partial<Preferences>) => void
  saving: boolean
}

// The default serves views rendered without the provider (tests, the gallery): brand, sidebar.
export const PreferencesContext = createContext<PreferencesState>({
  preferences: DEFAULT_PREFERENCES,
  accent: null,
  update: () => undefined,
  saving: false,
})

export function usePreferences(): PreferencesState {
  return useContext(PreferencesContext)
}

type Pending = { userId: number; preferences: Preferences }

/**
 * Preferences saved on the account. Changes apply optimistically; the server's answer replaces
 * the signed-in user, and a failure rolls back to the last saved value. Theme, accent and density
 * are applied to <html>; a local copy only avoids a flash before `/auth/me` answers next time.
 */
export function usePreferencesState(): PreferencesState {
  const { state, replaceUser } = useAuth()
  const { mode, setMode } = useTheme()
  const toast = useToast()
  const user = state.status === 'signedIn' ? state.user : null
  const [pending, setPending] = useState<Pending | null>(null)
  const latest = useRef(0)

  const preferences = useMemo<Preferences>(() => {
    if (!user) return DEFAULT_PREFERENCES
    return pending?.userId === user.id ? pending.preferences : { ...DEFAULT_PREFERENCES, ...user.preferences }
  }, [user, pending])
  const accent = useMemo(() => resolveAccent(preferences.accent, preferences.customAccent), [preferences.accent, preferences.customAccent])

  // Signed in: the account decides the theme. Signed out, the local or system theme stays.
  const accountTheme = user ? preferences.theme : null
  const modeRef = useRef(mode)
  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  useEffect(() => {
    if (accountTheme && accountTheme !== modeRef.current) setMode(accountTheme)
  }, [accountTheme, setMode])

  useLayoutEffect(() => {
    // While /auth/me loads, the copy applied in main.tsx stays.
    if (state.status === 'loading') return
    applyAccent(user ? accent : null)
    saveStoredAccent(user ? { accent: preferences.accent ?? null, customAccent: preferences.customAccent ?? null } : null)
  }, [state.status, user, accent, preferences.accent, preferences.customAccent])

  useLayoutEffect(() => {
    if (state.status === 'loading') return
    // Signed out, the next person at this browser starts from the default.
    applyDensity(user ? preferences.density : DEFAULT_DENSITY)
    saveStoredDensity(user ? preferences.density : null)
  }, [state.status, user, preferences.density])

  const update = useCallback(
    (patch: Partial<Preferences>) => {
      if (!user) return
      const next = { ...preferences, ...patch }
      const request = ++latest.current
      setPending({ userId: user.id, preferences: next })
      savePreferences(next)
        .then((saved) => {
          if (request !== latest.current) return
          replaceUser(saved)
          setPending(null)
        })
        .catch((error: unknown) => {
          if (request !== latest.current) return
          setPending(null)
          toastFailure(toast, error, PREFERENCES_TEXT.saveFailed)
        })
    },
    [user, preferences, replaceUser, toast],
  )

  return useMemo(() => ({ preferences, accent, update, saving: pending !== null }), [preferences, accent, update, pending])
}
