import { useCallback, useEffect, useState } from 'react'

type RemoteState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: T; updatedAt: Date }

/**
 * Loads `load` when the component mounts (each tab mounts only when opened) and on `reload`.
 * The previous data stays visible while a reload runs; `refreshing` tells the toolbar.
 */
export function useRemote<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<RemoteState<T>>({ status: 'loading' })
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
      .then((data) => setState({ status: 'ready', data, updatedAt: new Date() }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', error })
      })
      .finally(() => {
        if (!controller.signal.aborted) setRefreshing(false)
      })
    return () => controller.abort()
  }, [load, revision])

  const reload = useCallback(() => {
    setRefreshing(true)
    setRevision((current) => current + 1)
  }, [])

  return { state, reload, refreshing }
}
