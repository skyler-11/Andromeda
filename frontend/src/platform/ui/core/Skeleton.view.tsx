import type { CSSProperties } from 'react'

import { cn } from '@/platform/ui/cn'
import { UI_TEXT } from '@/platform/ui/ui.messages'

type SkeletonProps = {
  /** Number of placeholder lines. */
  lines?: number
  className?: string
  style?: CSSProperties
  label?: string
}

/** Placeholder while content loads; announced once as a status, the bars are hidden from readers. */
export function Skeleton({ lines = 1, className, style, label = UI_TEXT.loading }: SkeletonProps) {
  return (
    <div role="status" className={cn('space-y-2', className)} style={style}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className={cn(
            'rounded-sm skeleton-shimmer motion-safe:animate-shimmer',
            lines === 1 ? 'h-full min-h-4' : 'h-4',
            lines > 1 && index === lines - 1 && 'w-2/3',
          )}
        />
      ))}
    </div>
  )
}
