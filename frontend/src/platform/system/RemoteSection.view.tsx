import { ArrowPathIcon } from '@heroicons/react/20/solid'
import type { ReactNode } from 'react'

import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { Button, Skeleton } from '@/platform/ui'

import type { useRemote } from './system.hook'
import { SYSTEM_TEXT as TEXT } from './system.messages'

type RemoteSectionProps<T> = {
  remote: ReturnType<typeof useRemote<T>>
  /** Extra buttons next to Refresh, e.g. "Back up now". */
  actions?: ReactNode
  children: (data: T) => ReactNode
}

/** Refresh button, "Updated hh:mm:ss", and loading/error states around one tab's data. */
export function RemoteSection<T>({ remote, actions, children }: RemoteSectionProps<T>) {
  const { state, reload, refreshing } = remote
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-end gap-3">
        {state.status === 'ready' && (
          <p role="status" className="mr-auto text-sm text-fg-muted">
            {TEXT.updated(state.updatedAt.toLocaleTimeString())}
          </p>
        )}
        {actions}
        <Button variant="outline" size="sm" icon={ArrowPathIcon} loading={refreshing} onClick={reload}>
          {TEXT.refresh}
        </Button>
      </div>
      {state.status === 'loading' && <Skeleton lines={4} label={TEXT.loading} />}
      {state.status === 'error' && (
        <div className="space-y-2">
          <FormError message={errorMessage(state.error)} />
          <Button variant="outline" onClick={reload}>
            {TEXT.retry}
          </Button>
        </div>
      )}
      {state.status === 'ready' && children(state.data)}
    </div>
  )
}
