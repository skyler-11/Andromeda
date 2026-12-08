import { ArrowRightIcon } from '@heroicons/react/20/solid'
import { Link } from 'react-router'

import { cardClasses, cn, IconTile, type Tint } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import type { DashboardCard } from './dashboard.api'
import { useCountUp } from './dashboard.hook'

type StatCardProps = { card: DashboardCard; icon: IconComponent }

function StatContent({ card, icon }: StatCardProps) {
  const shown = useCountUp(card.value)
  const tint: Tint = card.tone
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <IconTile icon={icon} tint={tint} />
        {card.href && (
          <ArrowRightIcon
            aria-hidden="true"
            className="size-4 text-fg-muted transition-transform group-hover:translate-x-0.5 group-hover:text-fg"
          />
        )}
      </div>
      <p className="mt-3 text-sm font-medium text-fg-muted sm:mt-4">{card.label}</p>
      {/* The animated number is decorative; assistive technology gets the exact value once. */}
      <p className="mt-1 text-2xl font-bold tracking-tight text-fg tabular-nums sm:text-3xl">
        <span aria-hidden="true">{shown.toLocaleString()}</span>
        <span className="sr-only">{card.value.toLocaleString()}</span>
      </p>
      {card.description && <p className="mt-1 text-sm text-fg-muted max-sm:sr-only">{card.description}</p>}
    </>
  )
}

/** One number from `GET /dashboard`, in a tone-coloured tile; the whole card links to `href`. */
export function StatCard({ card, icon }: StatCardProps) {
  const className = cn(cardClasses({ interactive: Boolean(card.href) }), 'group block p-4 sm:p-5')
  if (card.href) {
    return (
      <Link to={card.href} className={className}>
        <StatContent card={card} icon={icon} />
      </Link>
    )
  }
  return (
    <div className={className}>
      <StatContent card={card} icon={icon} />
    </div>
  )
}
