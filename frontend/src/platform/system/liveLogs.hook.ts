import { useCallback, useEffect, useEffectEvent, useState } from 'react'

import { primeSession } from '@/platform/api/download'

import { logStreamUrl, type LogEntry, type LogLevel } from './system.api'

/** `connecting` until the server's `ready` frame, `live` after it, `polling` once the stream is given up. */
export type LiveStatus = 'connecting' | 'live' | 'polling'

/** Without a `ready` frame by then, a proxy is probably buffering the stream (IIS ARR by default). */
export const LIVE_READY_TIMEOUT_MS = 5_000
/** Failed connections in a row before falling back to polling. */
export const LIVE_MAX_FAILURES = 3
/** Wait before reconnecting after an error; the server's own `retry` hint. */
export const LIVE_RETRY_MS = 3_000
/** Lines kept in the browser; older ones drop off the end. */
export const LIVE_MAX_ROWS = 500

function parseEntry(data: unknown): LogEntry | null {
  if (typeof data !== 'string') return null
  try {
    const value: unknown = JSON.parse(data)
    if (typeof value !== 'object' || value === null) return null
    const entry = value as Partial<LogEntry>
    if (typeof entry.level !== 'string' || typeof entry.event !== 'string' || typeof entry.fields !== 'object' || entry.fields === null) return null
    return { timestamp: entry.timestamp ?? null, level: entry.level, event: entry.event, logger: entry.logger ?? null, requestId: entry.requestId ?? null, fields: entry.fields }
  } catch {
    return null
  }
}

const prepend = (lines: readonly LogEntry[], entry: LogEntry) => [entry, ...lines].slice(0, LIVE_MAX_ROWS)

/**
 * The live server log over Server-Sent Events (`GET /admin/logs/stream`, CONTRACT.md §6.4).
 * EventSource sends the session cookie; the access cookie is refreshed through the API client
 * before each connection, because EventSource cannot do that itself. The stream reconnects when
 * the server ends it (every 5 minutes) and after an error; with no `ready` frame within 5 s, or
 * after 3 failed connections, it gives up and the caller polls instead (`status === 'polling'`).
 */
export function useLiveLogs(enabled: boolean, level: LogLevel) {
  const [status, setStatus] = useState<LiveStatus>('connecting')
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [pending, setPending] = useState<LogEntry[]>([])
  const [paused, setPaused] = useState(false)
  const polling = status === 'polling'

  const receive = useEffectEvent((entry: LogEntry) => {
    if (paused) setPending((current) => prepend(current, entry))
    else setEntries((current) => prepend(current, entry))
  })

  useEffect(() => {
    if (!enabled || polling) return
    let stopped = false
    let failures = 0
    let source: EventSource | null = null
    let readyTimer: ReturnType<typeof setTimeout> | undefined
    let retryTimer: ReturnType<typeof setTimeout> | undefined

    const close = () => {
      clearTimeout(readyTimer)
      source?.close()
      source = null
    }
    const fallBack = () => {
      stopped = true
      close()
      clearTimeout(retryTimer)
      setStatus('polling')
    }
    const connect = async () => {
      await primeSession()
      if (stopped) return
      const stream = new EventSource(logStreamUrl(level))
      source = stream
      readyTimer = setTimeout(fallBack, LIVE_READY_TIMEOUT_MS)
      stream.addEventListener('ready', () => {
        clearTimeout(readyTimer)
        failures = 0
        setStatus('live')
      })
      stream.addEventListener('log', (event) => {
        const entry = parseEntry((event as MessageEvent).data)
        if (entry) receive(entry)
      })
      // The server ends each stream after 5 minutes; reconnecting checks the session again.
      stream.addEventListener('end', () => {
        close()
        void connect()
      })
      stream.addEventListener('error', () => {
        if (source !== stream) return
        // Reconnect ourselves (after refreshing the session) rather than let EventSource retry blindly.
        close()
        failures += 1
        if (failures >= LIVE_MAX_FAILURES) {
          fallBack()
          return
        }
        setStatus('connecting')
        retryTimer = setTimeout(() => void connect(), LIVE_RETRY_MS)
      })
    }

    void connect()
    return () => {
      stopped = true
      close()
      clearTimeout(retryTimer)
    }
  }, [enabled, level, polling])

  /** Begin a live view showing `seed` (the lines already loaded) until new lines arrive. */
  const start = useCallback((seed: readonly LogEntry[]) => {
    setEntries(seed.slice(0, LIVE_MAX_ROWS))
    setPending([])
    setPaused(false)
    setStatus('connecting')
  }, [])

  const pause = useCallback(() => setPaused(true), [])

  const resume = useCallback(() => {
    setEntries((current) => [...pending, ...current].slice(0, LIVE_MAX_ROWS))
    setPending([])
    setPaused(false)
  }, [pending])

  return { status, entries, pending: pending.length, paused, start, pause, resume }
}
