import { appStorageKey, readStorage, removeStorage, writeStorage } from '@/platform/ui/storage'

/** Row height and list spacing (Personalize). Comfortable is the default. */
export type Density = 'comfortable' | 'compact'

export const DENSITIES: readonly Density[] = ['comfortable', 'compact']
export const DEFAULT_DENSITY: Density = 'comfortable'

/** Local copy of the account's density, applied before `/auth/me` answers to avoid a jump. */
export const DENSITY_STORAGE_KEY = appStorageKey('density')

function isDensity(value: unknown): value is Density {
  return DENSITIES.some((density) => density === value)
}

export function readStoredDensity(): Density {
  const stored = readStorage(DENSITY_STORAGE_KEY)
  return isDensity(stored) ? stored : DEFAULT_DENSITY
}

/** null (or the default) removes the copy, e.g. on sign-out, so the next person gets the default. */
export function saveStoredDensity(density: Density | null): void {
  if (density === null || density === DEFAULT_DENSITY) removeStorage(DENSITY_STORAGE_KEY)
  else writeStorage(DENSITY_STORAGE_KEY, density)
}

/** `data-density` on <html> switches the density tokens in tokens.css. */
export function applyDensity(density: Density, root: HTMLElement = document.documentElement): void {
  root.setAttribute('data-density', isDensity(density) ? density : DEFAULT_DENSITY)
}
