import type { ComponentPropsWithRef, ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'

import { cardClasses } from './card.styles'

type CardProps = ComponentPropsWithRef<'section'> & {
  /** Lifts on hover; for cards that are (or contain) one large link. */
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
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-border px-6 py-4', className)} {...rest}>
      <div className="min-w-0 space-y-1">
        {title && <h2 className="text-base font-semibold tracking-tight">{title}</h2>}
        {description && <p className="text-sm text-fg-muted">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function CardBody({ className, ...rest }: ComponentPropsWithRef<'div'>) {
  return <div className={cn('px-6 py-5', className)} {...rest} />
}

export function CardFooter({ className, ...rest }: ComponentPropsWithRef<'div'>) {
  return (
    <div
      className={cn('flex flex-wrap justify-end gap-3 rounded-b-2xl border-t border-border bg-surface-muted/60 px-6 py-3', className)}
      {...rest}
    />
  )
}
