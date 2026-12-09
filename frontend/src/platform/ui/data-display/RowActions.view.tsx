import { EllipsisHorizontalIcon } from '@heroicons/react/20/solid'

import { IconButton } from '@/platform/ui/core/Button.view'
import { Dropdown } from '@/platform/ui/core/Dropdown.view'
import type { IconComponent } from '@/platform/ui/icon'
import { UI_TEXT } from '@/platform/ui/ui.messages'

/** One action on a table row: an icon button when there is room, an item of the "More" menu otherwise. */
export type RowAction = {
  label: string
  icon: IconComponent
  onSelect: () => void
  disabled?: boolean
  loading?: boolean
  /**
   * Why the action is unavailable: the button's tooltip (announced, with `aria-disabled` so it
   * stays focusable), or the menu item's second line.
   */
  unavailable?: string
  tone?: 'default' | 'danger'
}

type RowActionsProps = {
  actions: readonly RowAction[]
  /** Names the row in the menu button, e.g. "More actions for alex". */
  rowLabel: string
  compact: boolean
}

/** A row's actions: right-aligned icon buttons, or one "More" menu when space is short. */
export function RowActions({ actions, rowLabel, compact }: RowActionsProps) {
  if (actions.length === 0) return null
  if (compact) {
    return (
      <Dropdown
        iconOnly
        size="sm"
        ariaLabel={UI_TEXT.moreActions(rowLabel)}
        trigger={<EllipsisHorizontalIcon aria-hidden="true" className="size-5" />}
        items={actions.map((action) => ({
          label: action.label,
          icon: action.icon,
          tone: action.tone,
          disabled: action.disabled || action.loading || action.unavailable !== undefined,
          description: action.unavailable,
          onSelect: action.onSelect,
        }))}
      />
    )
  }
  return (
    <>
      {actions.map((action) =>
        action.unavailable !== undefined ? (
          // aria-disabled, not disabled: the button stays focusable so the reason can be read.
          <IconButton key={action.label} icon={action.icon} size="sm" label={action.label} tooltip={action.unavailable} aria-disabled="true" />
        ) : (
          <IconButton
            key={action.label}
            icon={action.icon}
            size="sm"
            label={action.label}
            loading={action.loading}
            disabled={action.disabled}
            onClick={action.onSelect}
          />
        ),
      )}
    </>
  )
}
