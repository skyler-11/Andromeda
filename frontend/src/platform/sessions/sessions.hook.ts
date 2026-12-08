import { useCallback, useEffect, useState } from 'react'

import type { SessionInfo } from './sessions.api'

type ListState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; sessions: SessionInfo[] }

/** Loads a session list with `load` and reloads it on demand, e.g. after signing one out. */
export function useSessionList(load: (signal: AbortSignal) => Promise<SessionInfo[]>) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<ListState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
      .then((sessions) => setState({ status: 'ready', sessions }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', error })
      })
    return () => controller.abort()
  }, [load, revision])

  // The list stays visible while it reloads, so rows do not jump after an action.
  const reload = useCallback(() => setRevision((current) => current + 1), [])
  return { state, reload }
}
