import { ArrowRightStartOnRectangleIcon, CheckCircleIcon, NoSymbolIcon, TrashIcon, XMarkIcon } from '@heroicons/react/20/solid'

import { Button, Modal, type IconComponent } from '@/platform/ui'

import type { BulkAction } from './users.api'
import { USERS_TEXT } from './users.messages'
import type { BulkFailure } from './users.status'

const TEXT = USERS_TEXT.bulk
const ACTIONS: { action: BulkAction; icon: IconComponent }[] = [
  { action: 'activate', icon: CheckCircleIcon },
  { action: 'deactivate', icon: NoSymbolIcon },
  { action: 'revokeSessions', icon: ArrowRightStartOnRectangleIcon },
  { action: 'delete', icon: TrashIcon },
]

type BarProps = {
  count: number
  pending: BulkAction | null
  onAction: (action: BulkAction) => void
  onClear: () => void
}

/**
 * Shown while rows are selected: the count and the actions for them. It stays below the top bar
 * while the list scrolls, so the actions remain in reach on a long page.
 */
export function BulkActionBar({ count, pending, onAction, onClear }: BarProps) {
  return (
    <div
      role="region"
      aria-label={USERS_TEXT.selection.toolbar}
      className="sticky top-16 z-20 flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface px-cell-x py-[calc(var(--spacing-item)/2)]"
    >
      <p role="status" className="mr-2 text-sm font-medium text-fg">
        {USERS_TEXT.selection.count(count)}
      </p>
      {ACTIONS.map(({ action, icon }) => (
        <Button
          key={action}
          size="sm"
          variant="outline"
          icon={icon}
          loading={pending === action}
          disabled={pending !== null}
          onClick={() => onAction(action)}
        >
          {TEXT.labels[action]}
        </Button>
      ))}
      <Button size="sm" variant="ghost" icon={XMarkIcon} disabled={pending !== null} onClick={onClear} className="ml-auto">
        {USERS_TEXT.selection.clear}
      </Button>
    </div>
  )
}

type FailuresProps = { failures: readonly BulkFailure[]; open: boolean; onClose: () => void }

/** After a bulk action: each account that was refused, and why. */
export function BulkFailuresDialog({ failures, open, onClose }: FailuresProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={TEXT.failuresTitle}
      description={TEXT.failuresDescription}
      footer={<Button onClick={onClose}>{TEXT.close}</Button>}
    >
      <ul className="divide-y divide-border rounded-md border border-border">
        {failures.map((failure) => (
          <li key={failure.userId} className="px-cell-x py-cell-y text-sm">
            <span className="block font-medium text-fg">{failure.username}</span>
            <span className="block text-fg-muted">{failure.message}</span>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
