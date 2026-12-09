import { appStorageKey, readStorage, removeStorage, writeStorage } from '@/platform/ui/storage'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system']
export const THEME_STORAGE_KEY = appStorageKey('theme')
/** Dark is the brand's default: for a browser with no stored choice and before preferences load. */
export const DEFAULT_THEME_MODE: ThemeMode = 'dark'

function isThemeMode(value: unknown): value is ThemeMode {
  return THEME_MODES.some((mode) => mode === value)
}

export function readThemeMode(): ThemeMode {
  const stored = readStorage(THEME_STORAGE_KEY)
  return isThemeMode(stored) ? stored : DEFAULT_THEME_MODE
}

export function saveThemeMode(mode: ThemeMode): void {
  writeStorage(THEME_STORAGE_KEY, mode)
}

/** The operating system's colour-scheme query; absent in some embedded browsers and in jsdom. */
export function darkSchemeQuery(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : undefined
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode !== 'system') return mode
  return darkSchemeQuery()?.matches ? 'dark' : 'light'
}

export function applyTheme(theme: ResolvedTheme, root: HTMLElement = document.documentElement): void {
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
}

/** Local copy of the account's accent, applied before `/auth/me` answers to avoid a flash. */
export const ACCENT_STORAGE_KEY = appStorageKey('accent')

export type StoredAccent = { accent: string | null; customAccent: string | null }

export function readStoredAccent(): StoredAccent {
  try {
    const parsed: unknown = JSON.parse(readStorage(ACCENT_STORAGE_KEY) ?? 'null')
    if (parsed && typeof parsed === 'object') {
      const { accent, customAccent } = parsed as Record<string, unknown>
      return { accent: typeof accent === 'string' ? accent : null, customAccent: typeof customAccent === 'string' ? customAccent : null }
    }
  } catch {
    // Unreadable copies are ignored; the account's value arrives with /auth/me.
  }
  return { accent: null, customAccent: null }
}

/** null removes the copy, e.g. on sign-out, so the next person at this browser sees the brand. */
export function saveStoredAccent(value: StoredAccent | null): void {
  if (value === null || value.accent === null) removeStorage(ACCENT_STORAGE_KEY)
  else writeStorage(ACCENT_STORAGE_KEY, JSON.stringify(value))
}