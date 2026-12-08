import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react'
import { CheckIcon } from '@heroicons/react/20/solid'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { buttonClasses, iconButtonClasses, type ButtonVariant } from './button.styles'

type ItemBase = { label: string; icon?: IconComponent; tone?: 'default' | 'danger'; selected?: boolean; disabled?: boolean }

export type DropdownItem =
  | (ItemBase & { onSelect: () => void; to?: never })
  | (ItemBase & { to: string; onSelect?: never })
  | { separator: true }

type DropdownProps = {
  /** Visible trigger content. With `iconOnly`, pass an icon and an `ariaLabel`. */
  trigger: ReactNode
  ariaLabel?: string
  items: readonly DropdownItem[]
  variant?: ButtonVariant
  iconOnly?: boolean
  align?: 'start' | 'end'
  className?: string
}

const itemClass = (tone: ItemBase['tone']) =>
  cn(
    'flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm data-disabled:opacity-50',
    'data-focus:bg-surface-muted',
    tone === 'danger' ? 'text-danger-soft-fg' : 'text-fg',
  )

function ItemContent({ item }: { item: ItemBase }) {
  const Icon = item.icon
  return (
    <>
      {Icon && <Icon className="size-4 shrink-0" />}
      <span className="flex-1">{item.label}</span>
      {item.selected && (
        <>
          <CheckIcon aria-hidden="true" className="size-4 text-accent" />
          <span className="sr-only">{UI_TEXT.selected}</span>
        </>
      )}
    </>
  )
}

/** Menu button: Enter/Space/arrows open it, arrows move, Escape closes and refocuses the trigger. */
export function Dropdown({ trigger, ariaLabel, items, variant = 'ghost', iconOnly = false, align = 'end', className }: DropdownProps) {
  return (
    <Menu>
      <MenuButton
        aria-label={ariaLabel}
        className={cn(iconOnly ? iconButtonClasses({ variant }) : buttonClasses({ variant }), className)}
      >
        {trigger}
      </MenuButton>
      <MenuItems
        anchor={align === 'end' ? 'bottom end' : 'bottom start'}
        // The panel takes focus while open; the active item shows the highlight instead of an outline.
        className="z-50 mt-1 min-w-48 rounded-md border border-border bg-surface p-1 shadow-lg [--anchor-gap:4px] focus:outline-none"
      >
        {items.map((item, index) => {
          if ('separator' in item) return <MenuSeparator key={`separator-${index}`} className="my-1 h-px bg-border" />
          return (
            <MenuItem key={item.label} disabled={item.disabled}>
              {item.to !== undefined ? (
                <Link to={item.to} className={itemClass(item.tone)}>
                  <ItemContent item={item} />
                </Link>
              ) : (
                <button type="button" onClick={item.onSelect} className={itemClass(item.tone)}>
                  <ItemContent item={item} />
                </button>
              )}
            </MenuItem>
          )
        })}
      </MenuItems>
    </Menu>
  )
}
