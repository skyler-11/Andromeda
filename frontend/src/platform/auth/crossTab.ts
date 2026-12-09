import type { components } from '@/platform/api/schema.gen'

type SessionTimes = components['schemas']['SessionTimes']

/**
 * What one tab tells the app's other tabs in the same browser. Deliberately minimal: never a
 * token, name or other personal data, only the user's ID and the session's deadlines.
 */
export type CrossTabMessage =
  | { type: 'signed-out' }
  | { type: 'signed-in'; userId: number }
  | { type: 'refreshed'; userId: number; session: SessionTimes }

export type CrossTab = {
  post: (message: CrossTabMessage) => void
  /** Messages from other tabs (never this tab's own). */
  subscribe: (listener: (message: CrossTabMessage) => void) => () => void
  close: () => void
}

/** Channel and storage key, per app so apps on one origin do not hear each other. */
export function crossTabName(appKey: string): string {
  return `${appKey}:auth`
}

function isSessionTimes(value: unknown): value is SessionTimes {
  const session = value as Partial<Record<keyof SessionTimes, unknown>> | null
  return typeof session?.idleExpiresAt === 'string' && typeof session.expiresAt === 'string'
}

/** Accepts only well-formed messages; anything else on the channel or key is ignored. */
export function parseCrossTabMessage(value: unknown): CrossTabMessage | null {
  if (typeof value !== 'object' || value === null) return null
  const message = value as { type?: unknown; userId?: unknown; session?: unknown }
  if (message.type === 'signed-out') return { type: 'signed-out' }
  if (typeof message.userId !== 'number') return null
  if (message.type === 'signed-in') return { type: 'signed-in', userId: message.userId }
  if (message.type === 'refreshed' && isSessionTimes(message.session)) {
    return { type: 'refreshed', userId: message.userId, session: { idleExpiresAt: message.session.idleExpiresAt, expiresAt: message.session.expiresAt } }
  }
  return null
}

function broadcastChannel(name: string): CrossTab {
  const channel = new BroadcastChannel(name)
  return {
    post: (message) => channel.postMessage(message),
    subscribe: (listener) => {
      const onMessage = (event: MessageEvent) => {
        const message = parseCrossTabMessage(event.data)
        if (message) listener(message)
      }
      channel.addEventListener('message', onMessage)
      return () => channel.removeEventListener('message', onMessage)
    },
    close: () => channel.close(),
  }
}

// Browsers without BroadcastChannel: a `storage` event reaches every other tab of the origin. The
// entry is removed right after writing, so nothing lingers in storage; a nonce makes repeated
// messages distinct writes.
function storageChannel(key: string): CrossTab {
  return {
    post: (message) => {
      try {
        window.localStorage.setItem(key, JSON.stringify({ message, nonce: `${Date.now()}-${Math.random()}` }))
        window.localStorage.removeItem(key)
      } catch {
        // Storage disabled or full: other tabs catch up on their next request instead.
      }
    },
    subscribe: (listener) => {
      const onStorage = (event: StorageEvent) => {
        if (event.key !== key || !event.newValue) return
        let parsed: unknown
        try {
          parsed = JSON.parse(event.newValue)
        } catch {
          return
        }
        const message = parseCrossTabMessage((parsed as { message?: unknown } | null)?.message)
        if (message) listener(message)
      }
      window.addEventListener('storage', onStorage)
      return () => window.removeEventListener('storage', onStorage)
    },
    close: () => undefined,
  }
}

/** Open the app's cross-tab channel: BroadcastChannel where available, else `storage` events. */
export function openCrossTab(appKey: string): CrossTab {
  const name = crossTabName(appKey)
  return typeof BroadcastChannel === 'function' ? broadcastChannel(name) : storageChannel(name)
}
