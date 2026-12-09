import type { ComponentPropsWithRef } from 'react'

import { cn } from '@/platform/ui/cn'

import { tintClass, type Tint } from './tone'

export type BadgeProps = ComponentPropsWithRef<'span'> & {
  /** Any tint; the five tones (neutral, info, success, warning, danger) are a subset. */
  tone?: Tint
  /** A small dot before the text, for statuses. */
  dot?: boolean
  /**
   * The comet-gold highlight for "New" marks: a gold ring and dot with primary text. Gold never
   * colours the text itself (design-language.md). Ignores `tone`.
   */
  highlight?: boolean
}

/** Pill label. Text and fill come from the tint tokens, which meet 4.5:1 in both themes. */
export function Badge({ tone = 'neutral', dot = false, highlight = false, className, children, ...rest }: BadgeProps) {
  if (highlight) {
    return (
      <span
        className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-fg ring-1 ring-gold ring-inset', className)}
        {...rest}
      >
        <span aria-hidden="true" className="size-1.5 rounded-full bg-gold" />
        {children}
      </span>
    )
  }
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
