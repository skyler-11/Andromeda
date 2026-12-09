import { cn } from '@/platform/ui/cn'

/** Floating menu panel shared by dropdowns and the top navigation's section menus; animates in and out. */
export const menuPanelClasses =
  'z-50 min-w-52 origin-top rounded-md border border-border bg-surface-raised p-1 text-fg shadow-float motion-pop [--anchor-gap:6px] focus:outline-none'

/** One menu row; the keyboard/hover highlight is a neutral fill. */
export const menuItemClasses = (tone: 'default' | 'danger' = 'default') =>
  cn(
    'flex w-full items-center gap-2.5 rounded-sm px-2.5 py-[calc(var(--spacing-item)/2)] text-left text-sm data-disabled:cursor-not-allowed data-disabled:opacity-60',
    'data-focus:bg-surface-muted',
    tone === 'danger' ? 'text-danger-soft-fg' : 'text-fg',
  )
