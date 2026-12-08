import type { ComponentPropsWithRef } from 'react'
import { Link, type LinkProps } from 'react-router'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'

import { buttonClasses, iconButtonClasses, type ButtonStyle } from './button.styles'
import { Spinner } from './Spinner.view'
import { Tooltip, type TooltipPlacement } from './Tooltip.view'

export type ButtonProps = ComponentPropsWithRef<'button'> &
  ButtonStyle & {
    /** Shows a spinner and disables the button; keep the visible text meaningful (e.g. "Saving…"). */
    loading?: boolean
    icon?: IconComponent
    iconPosition?: 'start' | 'end'
  }

export function Button({
  variant,
  size,
  fullWidth,
  loading = false,
  icon: Icon,
  iconPosition = 'start',
  type = 'button',
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  const glyph = loading ? <Spinner size="sm" label={null} /> : Icon && <Icon className="size-4 shrink-0" />
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonClasses({ variant, size, fullWidth }), className)}
      {...rest}
    >
      {iconPosition === 'start' && glyph}
      {children}
      {iconPosition === 'end' && glyph}
    </button>
  )
}

export type ButtonLinkProps = LinkProps & ButtonStyle & { icon?: IconComponent }

/** A router link that looks like a button; use it for navigation, Button for actions. */
export function ButtonLink({ variant, size, fullWidth, icon: Icon, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={cn(buttonClasses({ variant, size, fullWidth }), className)} {...rest}>
      {Icon && <Icon className="size-4 shrink-0" />}
      {children}
    </Link>
  )
}

export type IconButtonProps = Omit<ComponentPropsWithRef<'button'>, 'children'> &
  Omit<ButtonStyle, 'fullWidth'> & {
    icon: IconComponent
    /** Required accessible name: icon-only controls have no visible text. Also shown as a tooltip. */
    label: string
    tooltipPlacement?: TooltipPlacement
    /** Replaces the icon with a spinner and disables the button. */
    loading?: boolean
    /**
     * Tooltip text other than the label, e.g. why the action is unavailable. Unlike the label it is
     * also announced (as a description). Pair with `aria-disabled` rather than `disabled`, which
     * would stop the button receiving the focus and hover that show the tooltip.
     */
    tooltip?: string
    tooltipAlign?: 'center' | 'end'
  }

export function IconButton({
  icon: Icon,
  label,
  variant,
  size,
  type = 'button',
  tooltipPlacement = 'top',
  tooltip,
  tooltipAlign,
  loading = false,
  disabled,
  className,
  ...rest
}: IconButtonProps) {
  return (
    <Tooltip content={tooltip ?? label} placement={tooltipPlacement} decorative={tooltip === undefined} align={tooltipAlign}>
      <button
        type={type}
        aria-label={label}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(iconButtonClasses({ variant, size }), className)}
        {...rest}
      >
        {loading ? <Spinner size="sm" label={null} /> : <Icon className="size-5" />}
      </button>
    </Tooltip>
  )
}
