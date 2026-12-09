import type { ComponentPropsWithRef, ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'

import { cardClasses } from './card.styles'

type CardProps = ComponentPropsWithRef<'section'> & {
  /** A stronger edge on hover; for cards that are (or contain) one large link. */
  interactive?: boolean
}

export function Card({ interactive = false, className, ...rest }: CardProps) {
  return <section className={cn(cardClasses({ interactive }), className)} {...rest} />
}

type CardHeaderProps = Omit<ComponentPropsWithRef<'div'>, 'title'> & {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
}

export function CardHeader({ title, description, actions, className, children, ...rest }: CardHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-border px-card py-[calc(var(--spacing-card)-4px)]', className)} {...rest}>
      <div className="min-w-0 space-y-1">
        {title && <h2 className="text-section text-fg">{title}</h2>}
        {description && <p className="text-sm text-fg-muted">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function CardBody({ className, ...rest }: ComponentPropsWithRef<'div'>) {
  return <div className={cn('p-card', className)} {...rest} />
}

/** Footer with the actions on the right, primary last. */
export function CardFooter({ className, ...rest }: ComponentPropsWithRef<'div'>) {
  return (
    <div
      className={cn('flex flex-wrap items-center justify-end gap-2 rounded-b-lg border-t border-border bg-surface-muted/40 px-card py-[calc(var(--spacing-card)-8px)]', className)}
      {...rest}
    />
  )
}
