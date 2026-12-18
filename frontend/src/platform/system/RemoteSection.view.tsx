import { ArrowPathIcon } from '@heroicons/react/20/solid'
import type { ReactNode } from 'react'

import { FormError } from '@/platform/auth/form.view'
import type { RemoteState } from '@/platform/api/query'
import { Button, Skeleton } from '@/platform/ui'

import { SYSTEM_TEXT as TEXT } from './system.messages'

type RemoteSectionProps<T> = {
  remote: { state: RemoteState<T>; reload: () => void; refreshing: boolean }
  /** Extra controls next to Refresh, e.g. "Back up now". */
  actions?: ReactNode
  showToolbar?: boolean
  children: (data: T) => ReactNode
}

/** Refresh button, "Updated hh:mm:ss", and loading/error states around one tab's data. */
export function RemoteSection<T>({ remote, actions, showToolbar = true, children }: RemoteSectionProps<T>) {
  const { state, reload, refreshing } = remote
  return (
    <div className="space-y-4">
      {showToolbar && <div className="flex flex-wrap items-center justify-end gap-3">
        {state.status === 'ready' && (
          <p role="status" className="mr-auto text-xs text-fg-muted tabular-nums">
            {TEXT.updated(state.updatedAt.toLocaleTimeString())}
          </p>
        )}
        {actions}
        <Button variant="outline" size="sm" icon={ArrowPathIcon} loading={refreshing} onClick={reload}>
          {TEXT.refresh}
        </Button>
      </div>}
      {state.status === 'loading' && <Skeleton lines={4} label={TEXT.loading} />}
      {state.status === 'error' && (
        <div className="space-y-2">
          <FormError error={state.error} />
          <Button variant="outline" onClick={reload}>
            {TEXT.retry}
          </Button>
        </div>
      )}
      {state.status === 'ready' && children(state.data)}
    </div>
  )
}
