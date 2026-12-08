import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react'
import { CheckIcon } from '@heroicons/react/20/solid'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { buttonClasses, iconButtonClasses, type ButtonVariant } from './button.styles'

type ItemBase = {
  label: string
  icon?: IconComponent
  tone?: 'default' | 'danger'
  selected?: boolean
  disabled?: boolean
  /** Short pill after the label, e.g. "New"; part of the item's accessible name. */
  badge?: string
}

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
    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm data-disabled:opacity-50',
    'data-focus:bg-(--tint-soft)',
    tone === 'danger' ? 'text-danger-soft-fg' : 'text-fg',
  )

function ItemContent({ item }: { item: ItemBase }) {
  const Icon = item.icon
  return (
    <>
      {Icon && <Icon className="size-4 shrink-0 opacity-80" />}
      <span className="flex-1">{item.label}</span>
      {item.badge && ' '}
      {item.badge && (
        <span className="rounded-full bg-(--tint-solid) px-2 py-0.5 text-[0.7rem] font-semibold text-(--tint-on-solid)">{item.badge}</span>
      )}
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
        className="tint-primary z-50 min-w-52 origin-top animate-pop-in rounded-xl border border-border bg-surface-raised p-1.5 elevate-xl [--anchor-gap:8px] focus:outline-none"
      >
        {items.map((item, index) => {
          if ('separator' in item) return <MenuSeparator key={`separator-${index}`} className="my-1.5 h-px bg-border" />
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
