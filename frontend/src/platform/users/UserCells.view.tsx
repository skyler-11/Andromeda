import { Badge, Tooltip } from '@/platform/ui'
import { formatDate, formatDateTime, relativeTime } from '@/platform/ui/format'

import type { ManagedUser } from './users.api'
import { USERS_TEXT as TEXT } from './users.messages'
import { isLocked } from './users.status'

function LockStatus({ user }: { user: ManagedUser }) {
  if (!isLocked(user)) return null
  return (
    <>
      <Badge dot tone="danger">
        {TEXT.status.locked}
      </Badge>
      {user.requiresUnlock ? (
        <span className="text-xs font-medium text-danger-soft-fg">{TEXT.status.needsAdminUnlock}</span>
      ) : (
        user.lockedUntil && (
          <span className="text-xs text-danger-soft-fg">{TEXT.status.lockedUntil(new Date(user.lockedUntil).toLocaleString())}</span>
        )
      )}
    </>
  )
}

export function UserStatusCell({ user }: { user: ManagedUser }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Badge dot tone={user.isActive ? 'success' : 'neutral'}>
        {user.isActive ? TEXT.active : TEXT.inactive}
      </Badge>
      {user.mustChangePassword && <span className="text-xs text-fg-muted">{TEXT.passwordChangeRequired}</span>}
      <LockStatus user={user} />
    </div>
  )
}

/** "3 days ago", with the exact time on hover; "Never" for an account that never signed in. */
export function LastSignIn({ at }: { at: string | null }) {
  if (!at) return <span className="text-fg-muted">{TEXT.never}</span>
  return (
    <time dateTime={at} title={formatDateTime(at)} className="whitespace-nowrap">
      {relativeTime(at)}
    </time>
  )
}

export function CreatedAt({ at }: { at: string }) {
  return (
    <time dateTime={at} title={formatDateTime(at)} className="whitespace-nowrap">
      {formatDate(at)}
    </time>
  )
}

// Matches the design system's Checkbox control; a table cell has no room for a visible label.
const boxClass = 'size-4 align-middle accent-action-edge aria-disabled:cursor-not-allowed aria-disabled:opacity-50'

type RowCheckboxProps = { user: ManagedUser; checked: boolean; self: boolean; onChange: (checked: boolean) => void }

/**
 * Selects one row. The signed-in user's own row cannot be selected: `aria-disabled` (not
 * `disabled`) keeps it focusable, so keyboard users can reach the tooltip that says why.
 */
export function RowCheckbox({ user, checked, self, onChange }: RowCheckboxProps) {
  if (self) {
    return (
      <Tooltip content={TEXT.selection.self}>
        <input type="checkbox" className={boxClass} aria-label={TEXT.selection.one(user.username)} aria-disabled="true" checked={false} onChange={() => undefined} />
      </Tooltip>
    )
  }
  return <input type="checkbox" className={boxClass} aria-label={TEXT.selection.one(user.username)} checked={checked} onChange={(event) => onChange(event.target.checked)} />
}

type SelectAllProps = { selected: number; selectable: number; onChange: (checked: boolean) => void }

/** Selects every selectable row on the page; mixed ("indeterminate") when only some are selected. */
export function SelectAllCheckbox({ selected, selectable, onChange }: SelectAllProps) {
  const all = selectable > 0 && selected === selectable
  return (
    <input
      type="checkbox"
      className={boxClass}
      aria-label={TEXT.selection.all}
      checked={all}
      disabled={selectable === 0}
      ref={(element) => {
        if (element) element.indeterminate = selected > 0 && !all
      }}
      onChange={(event) => onChange(event.target.checked)}
    />
  )
}
