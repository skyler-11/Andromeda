import { cn } from '@/platform/ui/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'inverse'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-2 rounded-lg border font-medium transition duration-150 ' +
  'active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0 ' +
  'aria-disabled:cursor-not-allowed aria-disabled:opacity-60'

const variants: Record<ButtonVariant, string> = {
  // The brand fill is light, so it carries dark text and a darker edge for a 3:1 boundary.
  primary: 'border-action-edge bg-action text-on-action elevate-sm hover:bg-action-hover hover:elevate-md',
  secondary: 'border-transparent bg-action-alt text-on-action-alt elevate-sm hover:bg-action-alt-hover hover:elevate-md',
  outline: 'border-border-strong bg-surface text-fg hover:bg-surface-muted',
  ghost: 'border-transparent bg-transparent text-fg hover:bg-surface-muted',
  danger: 'border-transparent bg-danger-solid text-on-danger-solid elevate-sm hover:bg-danger-solid-hover',
  // For the gradient top bar and other dark brand surfaces: white text, translucent hover.
  inverse: 'border-transparent bg-transparent text-on-header hover:bg-white/15',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-8 px-3 text-sm',
  md: 'min-h-10 px-4 text-sm',
  lg: 'min-h-11 px-5 text-base',
}

export type ButtonStyle = { variant?: ButtonVariant; size?: ButtonSize; fullWidth?: boolean }

/** Button look for elements that are not <button>, such as router links. */
export function buttonClasses({ variant = 'primary', size = 'md', fullWidth = false }: ButtonStyle = {}): string {
  return cn(base, variants[variant], sizes[size], fullWidth && 'w-full')
}

const iconSizes: Record<ButtonSize, string> = { sm: 'size-8', md: 'size-10', lg: 'size-11' }

export function iconButtonClasses({ variant = 'ghost', size = 'md' }: Omit<ButtonStyle, 'fullWidth'> = {}): string {
  return cn(base, variants[variant], iconSizes[size])
}
