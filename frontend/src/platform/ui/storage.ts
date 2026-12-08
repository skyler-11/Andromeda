// Build-time short name keeps preferences of apps that share an origin apart. It is read
// synchronously because the theme must be applied before the first render, before `/meta` loads.
const prefix = import.meta.env.VITE_APP_SHORT_NAME?.trim() || 'andromeda'

export function appStorageKey(name: string): string {
  return `${prefix}:${name}`
}

export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Storage can be blocked by policy or private browsing; the preference then lasts for the page only.
  }
}

export function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // See writeStorage.
  }
}