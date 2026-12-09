import { ArrowRightIcon } from '@heroicons/react/20/solid'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'

import { cardClasses, cn, useCountUp } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import type { DashboardCard } from './dashboard.api'

type StatCardProps = { card: DashboardCard; icon: IconComponent; featured?: boolean; className?: string; style?: CSSProperties }

// Colour with purpose: only cards that ask for attention carry a status dot.
const ATTENTION_DOTS: Partial<Record<DashboardCard['tone'], string>> = {
  warning: 'bg-(--app-tint-warning-solid)',
  danger: 'bg-(--app-tint-danger-solid)',
}

function StatContent({ card, icon: Icon, featured }: StatCardProps) {
  const shown = useCountUp(card.value)
  const dot = card.value > 0 ? ATTENTION_DOTS[card.tone] : undefined
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-start gap-2 text-sm font-medium text-fg-muted">
          {dot && <span aria-hidden="true" className={cn('mt-[0.4375rem] size-1.5 shrink-0 rounded-full', dot)} />}
          {card.label}
        </p>
        <Icon aria-hidden="true" className="size-5 shrink-0 text-fg-muted" />
      </div>
      {/* The animated number is decorative; assistive technology gets the exact value once. */}
      <p className={cn('mt-4 font-display font-bold text-fg tabular-nums', featured ? 'text-5xl' : 'text-4xl')}>
        <span aria-hidden="true">{shown.toLocaleString()}</span>
        <span className="sr-only">{card.value.toLocaleString()}</span>
      </p>
      <div className="mt-2 flex items-end justify-between gap-3">
        {card.description ? <p className="text-sm text-fg-muted max-sm:sr-only">{card.description}</p> : <span />}
        {card.href && (
          <ArrowRightIcon aria-hidden="true" className="ml-auto size-4 shrink-0 text-fg-muted transition-transform group-hover:translate-x-0.5 group-hover:text-fg" />
        )}
      </div>
    </>
  )
}

/** One number from `GET /dashboard` on a hairline card; the whole card links to `href`. */
export function StatCard({ card, icon, featured = false, className, style }: StatCardProps) {
  const classes = cn(cardClasses({ interactive: Boolean(card.href) }), 'group flex flex-col justify-between p-card', className)
  if (card.href) {
    return (
      <Link to={card.href} className={classes} style={style}>
        <StatContent card={card} icon={icon} featured={featured} />
      </Link>
    )
  }
  return (
    <div className={classes} style={style}>
      <StatContent card={card} icon={icon} featured={featured} />
    </div>
  )
}
