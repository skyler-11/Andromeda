import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'

import {
  applyTheme,
  darkSchemeQuery,
  readThemeMode,
  resolveTheme,
  saveThemeMode,
  type ResolvedTheme,
  type ThemeMode,
} from './theme'

export type ThemeState = {
  mode: ThemeMode
  resolved: ResolvedTheme
  setMode: (mode: ThemeMode) => void
}

export const ThemeContext = createContext<ThemeState | undefined>(undefined)

export function useTheme(): ThemeState {
  const theme = useContext(ThemeContext)
  if (!theme) throw new Error('useTheme must be used inside ThemeProvider')
  return theme
}

/** Theme state backing ThemeProvider: stored mode, live system preference, class on <html>. */
export function useThemeState(): ThemeState {
  const [mode, setModeState] = useState<ThemeMode>(readThemeMode)
  const [systemDark, setSystemDark] = useState(() => darkSchemeQuery()?.matches ?? false)
  const resolved: ResolvedTheme = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode

  useEffect(() => {
    const query = darkSchemeQuery()
    if (!query) return
    const onChange = (event: MediaQueryListEvent) => {
      // Applied before the state update so components rendering for the new theme
      // (charts read CSS variables) already see the matching variables.
      if (mode === 'system') applyTheme(event.matches ? 'dark' : 'light')
      setSystemDark(event.matches)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [mode])

  useLayoutEffect(() => {
    applyTheme(resolved)
  }, [resolved])

  const setMode = useCallback((next: ThemeMode) => {
    saveThemeMode(next)
    applyTheme(resolveTheme(next))
    setModeState(next)
  }, [])

  return useMemo(() => ({ mode, resolved, setMode }), [mode, resolved, setMode])
}
