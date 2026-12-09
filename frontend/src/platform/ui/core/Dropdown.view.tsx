import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react'
import { CheckIcon } from '@heroicons/react/20/solid'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { buttonClasses, iconButtonClasses, type ButtonSize, type ButtonVariant } from './button.styles'
import { menuItemClasses, menuPanelClasses } from './menu.styles'

type ItemBase = {
  label: string
  icon?: IconComponent
  tone?: 'default' | 'danger'
  selected?: boolean
  disabled?: boolean
  /** Short pill after the label, e.g. "New"; part of the item's accessible name. */
  badge?: string
  /** A second line, e.g. why the item is unavailable; announced as part of the item. */
  description?: string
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
  size?: ButtonSize
  iconOnly?: boolean
  /** Disables the trigger, e.g. while the chosen action runs. */
  disabled?: boolean
  align?: 'start' | 'end'
  className?: string
}

function ItemContent({ item }: { item: ItemBase }) {
  const Icon = item.icon
  return (
    <>
      {Icon && <Icon aria-hidden="true" className="size-4 shrink-0 self-start text-fg-muted [&:not(:only-child)]:mt-0.5" />}
      <span className="min-w-0 flex-1">
        <span className="block">{item.label}</span>
        {item.description && <span className="block text-xs text-fg-muted">{item.description}</span>}
      </span>
      {item.badge && ' '}
      {item.badge && (
        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.7rem] font-semibold text-fg ring-1 ring-gold ring-inset">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-gold" />
          {item.badge}
        </span>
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
export function Dropdown({ trigger, ariaLabel, items, variant = 'ghost', size, iconOnly = false, disabled, align = 'end', className }: DropdownProps) {
  return (
    <Menu>
      <MenuButton
        aria-label={ariaLabel}
        disabled={disabled}
        className={cn(iconOnly ? iconButtonClasses({ variant, size }) : buttonClasses({ variant, size }), className)}
      >
        {trigger}
      </MenuButton>
      <MenuItems transition anchor={align === 'end' ? 'bottom end' : 'bottom start'} className={menuPanelClasses}>
        {items.map((item, index) => {
          if ('separator' in item) return <MenuSeparator key={`separator-${index}`} className="-mx-1 my-1 h-px bg-border" />
          return (
            <MenuItem key={item.label} disabled={item.disabled}>
              {item.to !== undefined ? (
                <Link to={item.to} className={menuItemClasses(item.tone)}>
                  <ItemContent item={item} />
                </Link>
              ) : (
                <button type="button" onClick={item.onSelect} className={menuItemClasses(item.tone)}>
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
