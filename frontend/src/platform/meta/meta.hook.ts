import { useEffect, useState } from 'react'

import { fetchAppMeta, type AppMeta } from './meta.api'

export type AppMetaState =
  | { status: 'loading' }
  | { status: 'ready'; meta: AppMeta }
  | { status: 'error'; error: Error }

export function useAppMeta(): AppMetaState {
  const [state, setState] = useState<AppMetaState>({ status: 'loading' })

  useEffect(() => {
    let active = true
    fetchAppMeta()
      .then((meta) => active && setState({ status: 'ready', meta }))
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', error: error instanceof Error ? error : new Error(String(error)) })
      })
    return () => {
      active = false
    }
  }, [])

  return state
}
