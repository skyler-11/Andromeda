import type { ComponentPropsWithRef } from 'react'

import { cn } from '@/platform/ui/cn'

import { toneClasses, type Tone } from './tone'

export type BadgeProps = ComponentPropsWithRef<'span'> & { tone?: Tone }

export function Badge({ tone = 'neutral', className, ...rest }: BadgeProps) {
  return (
    <span
      className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium', toneClasses[tone], className)}
      {...rest}
    />
  )
}
