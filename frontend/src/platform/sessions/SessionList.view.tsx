import { ComputerDesktopIcon, DevicePhoneMobileIcon } from '@heroicons/react/24/outline'
import type { ReactNode } from 'react'

import { FormError } from '@/platform/auth/form.view'
import { Badge, Button, cn, IconTile, Skeleton } from '@/platform/ui'
import { formatDateTime, relativeTime } from '@/platform/ui/format'

import type { SessionInfo } from './sessions.api'
import type { useSessionList } from './sessions.hook'
import { SESSIONS_TEXT as TEXT } from './sessions.messages'
import { describeUserAgent } from './userAgent'

const MOBILE = /\b(Android|iPhone|iPad)\b/

type SessionRowProps = { session: SessionInfo; action?: ReactNode }

/** One session: device label, address and times, with an optional action such as Sign out. */
export function SessionRow({ session, action }: SessionRowProps) {
  const device = describeUserAgent(session.userAgent)
  const mobile = MOBILE.test(session.userAgent ?? '')
  return (
    <li className={cn('flex flex-wrap items-center gap-4 px-card py-item', session.current && 'bg-accent-quiet')}>
      <IconTile icon={mobile ? DevicePhoneMobileIcon : ComputerDesktopIcon} />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-fg">
          {device}
          {session.current && (
            <Badge dot tone="primary">
              {TEXT.thisDevice}
            </Badge>
          )}
        </p>
        {/* Muted text is too faint on the accent tint (under 4.5:1 in dark mode). */}
        <p className={cn('flex flex-wrap gap-x-4 gap-y-1 text-sm', session.current ? 'text-fg' : 'text-fg-muted')}>
          <span>{session.ipAddress ?? TEXT.unknownAddress}</span>
          <span>
            {TEXT.lastActive}{' '}
            <time dateTime={session.lastUsedAt} title={formatDateTime(session.lastUsedAt)}>
              {relativeTime(session.lastUsedAt)}
            </time>
          </span>
          <span>
            {TEXT.signedIn} <time dateTime={session.createdAt}>{formatDateTime(session.createdAt)}</time>
          </span>
        </p>
      </div>
      {action}
    </li>
  )
}

type SessionListProps = {
  list: ReturnType<typeof useSessionList>
  label: string
  empty: string
  /** Action for each row; return nothing for rows without one. */
  action?: (session: SessionInfo) => ReactNode
}

/** Loading, error and ready states around a list of SessionRow. */
export function SessionList({ list, label, empty, action }: SessionListProps) {
  const { state, reload } = list
  if (state.status === 'loading') return <Skeleton lines={3} label={TEXT.loading} />
  if (state.status === 'error') {
    return (
      <div className="space-y-2">
        <FormError error={state.error} />
        <Button variant="outline" onClick={reload}>
          {TEXT.retry}
        </Button>
      </div>
    )
  }
  if (state.data.length === 0) return <p className="py-6 text-center text-fg-muted">{empty}</p>
  return (
    <ul aria-label={label} className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
      {state.data.map((session) => (
        <SessionRow key={session.id} session={session} action={action?.(session)} />
      ))}
    </ul>
  )
}
