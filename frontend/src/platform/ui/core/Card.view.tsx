import type { ComponentPropsWithRef, ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'

export function Card({ className, ...rest }: ComponentPropsWithRef<'section'>) {
  return <section className={cn('rounded-lg border border-border bg-surface text-fg shadow-sm', className)} {...rest} />
}

type CardHeaderProps = Omit<ComponentPropsWithRef<'div'>, 'title'> & {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
}

export function CardHeader({ title, description, actions, className, children, ...rest }: CardHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4', className)} {...rest}>
      <div className="min-w-0 space-y-1">
        {title && <h2 className="text-lg font-semibold">{title}</h2>}
        {description && <p className="text-sm text-fg-muted">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function CardBody({ className, ...rest }: ComponentPropsWithRef<'div'>) {
  return <div className={cn('px-5 py-4', className)} {...rest} />
}

export function CardFooter({ className, ...rest }: ComponentPropsWithRef<'div'>) {
  return (
    <div
      className={cn('flex flex-wrap justify-end gap-3 border-t border-border bg-surface-muted px-5 py-3', className)}
      {...rest}
    />
  )
}
