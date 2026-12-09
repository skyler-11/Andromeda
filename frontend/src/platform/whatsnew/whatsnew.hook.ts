import { useCallback, useSyncExternalStore } from 'react'

import { appStorageKey, readStorage, writeStorage } from '@/platform/ui/storage'

/** The app version whose release notes this browser has shown. */
export const WHATS_NEW_STORAGE_KEY = appStorageKey('whats-new-seen')
// Same-tab change event; prefixed like the key so it is this app's own.
const CHANGED = `${WHATS_NEW_STORAGE_KEY}:changed`

function subscribe(onChange: () => void): () => void {
  // Other tabs report through `storage`; this tab through its own event.
  window.addEventListener('storage', onChange)
  window.addEventListener(CHANGED, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGED, onChange)
  }
}

const read = () => readStorage(WHATS_NEW_STORAGE_KEY)

/**
 * Whether the notes for `version` are new to this browser, once per version: true until the user
 * opens What's new. Stored locally, so another browser shows the dot again. `seen` is the version
 * last opened here (null: never), so What's new can mark the releases that came after it.
 */
export function useWhatsNew(version: string | undefined) {
  const seen = useSyncExternalStore(subscribe, read, () => null)
  const markSeen = useCallback(() => {
    if (!version || read() === version) return
    writeStorage(WHATS_NEW_STORAGE_KEY, version)
    window.dispatchEvent(new Event(CHANGED))
  }, [version])
  return { unseen: Boolean(version) && seen !== version, seen, markSeen }
}
