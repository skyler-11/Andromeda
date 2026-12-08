import { cloneElement, useEffect, useId, useState, type ReactElement, type ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'

type TooltipTarget = ReactElement<{ 'aria-describedby'?: string }>

export type TooltipPlacement = 'top' | 'bottom'

type TooltipProps = {
  content: ReactNode
  /** One focusable element; it gets `aria-describedby` pointing at the tooltip. */
  children: TooltipTarget
  placement?: TooltipPlacement
  /**
   * The tooltip only repeats the target's accessible name (icon buttons): it is shown but hidden
   * from assistive technology, so the name is not read twice.
   */
  decorative?: boolean
  /** `end` lines the tooltip up with the target's right edge, for targets near the right of a scroll area. */
  align?: 'center' | 'end'
  className?: string
}

const placements = { top: 'bottom-full mb-2', bottom: 'top-full mt-2' }

/** Supplementary text on hover and keyboard focus; Escape hides it. Never put essential text here. */
export function Tooltip({ content, children, placement = 'top', decorative = false, align = 'center', className }: TooltipProps) {
  const id = useId()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const describedBy = [children.props['aria-describedby'], open && !decorative ? id : undefined].filter(Boolean).join(' ')
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {cloneElement(children, { 'aria-describedby': describedBy || undefined })}
      {open && (
        <span
          id={decorative ? undefined : id}
          role={decorative ? undefined : 'tooltip'}
          aria-hidden={decorative || undefined}
          className={cn(
            'pointer-events-none absolute z-50 w-max max-w-64 rounded-lg',
            align === 'end' ? 'right-0' : 'left-1/2 -translate-x-1/2',
            'animate-pop-in bg-neutral-900 px-2.5 py-1.5 text-xs font-medium text-white elevate-lg dark:bg-neutral-700',
            placements[placement],
            className,
          )}
        >
          {content}
        </span>
      )}
    </span>
  )
}
