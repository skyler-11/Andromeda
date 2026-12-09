import { cn } from '@/platform/ui/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-2 rounded-sm border font-medium whitespace-nowrap transition select-none press ' +
  'disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60'

const variants: Record<ButtonVariant, string> = {
  // The accent gradient with the derived (navy) label, and an edge for a 3:1 boundary on light pages.
  primary: 'border-action-edge text-on-action action-gradient',
  secondary: 'border-transparent bg-action-alt text-on-action-alt hover:bg-action-alt-hover',
  // Text-labelled buttons are identified by their text, so a hairline is enough (inputs keep 3:1).
  outline: 'border-border bg-surface text-fg hover:border-border-strong hover:bg-surface-muted',
  ghost: 'border-transparent bg-transparent text-fg-muted hover:bg-surface-muted hover:text-fg',
  danger: 'border-transparent bg-danger-solid text-on-danger-solid hover:bg-danger-solid-hover',
}

const sizes: Record<ButtonSize, string> = {
  // The density's control heights: 32/36px comfortable, 28/32px compact.
  sm: 'min-h-control-sm px-3 text-sm',
  md: 'min-h-control px-3.5 text-sm',
  lg: 'min-h-11 px-5 text-sm',
}

export type ButtonStyle = { variant?: ButtonVariant; size?: ButtonSize; fullWidth?: boolean }

/** Button look for elements that are not <button>, such as router links. */
export function buttonClasses({ variant = 'primary', size = 'md', fullWidth = false }: ButtonStyle = {}): string {
  return cn(base, variants[variant], sizes[size], fullWidth && 'w-full')
}

const iconSizes: Record<ButtonSize, string> = { sm: 'size-control-sm', md: 'size-control', lg: 'size-11' }

export function iconButtonClasses({ variant = 'ghost', size = 'md' }: Omit<ButtonStyle, 'fullWidth'> = {}): string {
  return cn(base, variants[variant], iconSizes[size])
}
