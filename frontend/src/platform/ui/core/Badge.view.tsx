import type { ComponentPropsWithRef } from 'react'

import { cn } from '@/platform/ui/cn'

import { tintClass, type Tint } from './tone'

export type BadgeProps = ComponentPropsWithRef<'span'> & {
  /** Any tint; the five tones (neutral, info, success, warning, danger) are a subset. */
  tone?: Tint
  /** A small dot before the text, for statuses. */
  dot?: boolean
}

/** Pill label. Text and fill come from the tint tokens, which meet 4.5:1 in both themes. */
export function Badge({ tone = 'neutral', dot = false, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-(--tint-tile) px-2.5 py-0.5 text-xs font-semibold text-(--tint-fg)',
        'ring-1 ring-(--tint-fg)/15 ring-inset',
        tintClass[tone],
        className,
      )}
      {...rest}
    >
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-(--tint-fg)" />}
      {children}
    </span>
  )
}
