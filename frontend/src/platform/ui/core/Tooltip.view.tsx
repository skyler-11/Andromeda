import { cloneElement, useEffect, useId, useState, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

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
  className?: string
}

const GAP = 6
const EDGE = 8

/**
 * Position the tooltip next to the anchor, inside the viewport: flipped below when there is no
 * room above (and the other way round), and slid sideways instead of being cut off at an edge.
 * Set through the CSSOM, which the Content-Security-Policy allows.
 */
function place(tip: HTMLElement | null, anchor: DOMRect, placement: TooltipPlacement) {
  if (!tip) return
  const width = tip.offsetWidth
  const height = tip.offsetHeight
  const roomAbove = anchor.top - GAP - height >= EDGE
  const roomBelow = anchor.bottom + GAP + height <= window.innerHeight - EDGE
  const above = placement === 'top' ? roomAbove || !roomBelow : !roomBelow && roomAbove
  const centre = anchor.left + anchor.width / 2 - width / 2
  const left = Math.max(EDGE, Math.min(centre, window.innerWidth - width - EDGE))
  tip.style.left = `${Math.round(left)}px`
  tip.style.top = `${Math.round(above ? anchor.top - GAP - height : anchor.bottom + GAP)}px`
}

/**
 * Supplementary text on hover and keyboard focus; Escape hides it. Rendered in a portal on
 * <body>, so scroll containers and table frames never clip it. Never put essential text here.
 */
export function Tooltip({ content, children, placement = 'top', decorative = false, className }: TooltipProps) {
  const id = useId()
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const open = anchor !== null

  useEffect(() => {
    if (!open) return
    const close = () => setAnchor(null)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    // The tooltip is fixed to the viewport: hide it rather than let it drift when the page moves.
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  const show = (event: { currentTarget: HTMLElement }) => setAnchor(event.currentTarget.getBoundingClientRect())
  const hide = () => setAnchor(null)
  const describedBy = [children.props['aria-describedby'], open && !decorative ? id : undefined].filter(Boolean).join(' ')
  return (
    <span className="inline-flex" onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
      {cloneElement(children, { 'aria-describedby': describedBy || undefined })}
      {anchor &&
        createPortal(
          <span
            ref={(tip) => place(tip, anchor, placement)}
            id={decorative ? undefined : id}
            role={decorative ? undefined : 'tooltip'}
            aria-hidden={decorative || undefined}
            className={cn(
              'pointer-events-none fixed top-0 left-0 z-[80] w-max max-w-72 animate-fade-in rounded-sm px-2 py-1 text-xs font-medium',
              'bg-neutral-900 text-white shadow-float dark:bg-secondary-700',
              className,
            )}
          >
            {content}
          </span>,
          document.body,
        )}
    </span>
  )
}
