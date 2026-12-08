import { ArrowRightIcon } from '@heroicons/react/20/solid'
import { CheckBadgeIcon } from '@heroicons/react/24/outline'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { errorMessage } from '@/platform/auth/form'
import { accentOf, navGroupsFor } from '@/platform/layout/nav'
import type { NavItem } from '@/platform/registry/registry'
import { Alert, BrandMark, Button, Card, cardClasses, cn, EmptyState, IconTile, Skeleton } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import { useDashboard } from './dashboard.hook'
import { FALLBACK_DASHBOARD_ICON } from './dashboard.icons'
import { dayPart, DASHBOARD_TEXT } from './dashboard.messages'
import { StatCard } from './StatCard.view'

type DashboardPageProps = {
  appName: string
  modules: readonly string[]
  /** The same entries as the sidebar; quick links show those this user may open, except Home. */
  nav: readonly NavItem[]
  /** Stat-card icons by card `key`, from the platform and enabled modules. */
  icons: Readonly<Record<string, IconComponent>>
}

function Hero({ appName, modules }: Pick<DashboardPageProps, 'appName' | 'modules'>) {
  const user = useCurrentUser()
  // Read once per visit: the greeting should not change while the page is open.
  const [now] = useState(() => new Date())
  return (
    <section className="relative overflow-hidden rounded-3xl border border-border bg-linear-120 from-(--app-hero-from) to-(--app-hero-to) p-6 elevate-lg sm:p-8">
      {/* Soft decorative light; text never sits on the brighter centre alone. */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-(--app-hero-from) opacity-70 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-semibold tracking-wide text-accent">{appName}</p>
          <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            {DASHBOARD_TEXT.greeting(dayPart(now), user.displayName)}
          </h1>
          <p className="text-fg-muted">{DASHBOARD_TEXT.subtitle}</p>
          <p className="text-xs text-fg-muted">{modules.length > 0 ? DASHBOARD_TEXT.modules(modules) : DASHBOARD_TEXT.noModules}</p>
        </div>
        <div className="flex flex-col items-end gap-2 max-sm:hidden">
          <BrandMark name={appName} size="lg" />
          <p className="text-sm font-medium text-fg-muted">
            {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
      </div>
    </section>
  )
}

function Stats({ icons }: Pick<DashboardPageProps, 'icons'>) {
  const { state, reload } = useDashboard()
  if (state.status === 'loading') {
    return (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" aria-busy="true">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} label={DASHBOARD_TEXT.loading} className="h-40 [&>div]:h-full [&>div]:rounded-2xl" />
        ))}
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <Alert tone="danger" role="alert" title={DASHBOARD_TEXT.loadFailed}>
        <p>{errorMessage(state.error)}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={reload}>
          {DASHBOARD_TEXT.retry}
        </Button>
      </Alert>
    )
  }
  if (state.data.cards.length === 0) {
    return (
      <Card>
        <EmptyState icon={CheckBadgeIcon} tint="success" title={DASHBOARD_TEXT.allSet.title} description={DASHBOARD_TEXT.allSet.description} />
      </Card>
    )
  }
  // Four columns only when the cards fill them evenly; otherwise three, so no row is left near-empty.
  const columns = state.data.cards.length % 4 === 0 ? 'xl:grid-cols-4' : 'lg:grid-cols-3'
  return (
    <div className={cn('grid grid-cols-2 gap-3 sm:gap-4', columns)}>
      {state.data.cards.map((card) => (
        <StatCard key={card.key} card={card} icon={icons[card.key] ?? FALLBACK_DASHBOARD_ICON} />
      ))}
    </div>
  )
}

function QuickLinks({ nav }: Pick<DashboardPageProps, 'nav'>) {
  const user = useCurrentUser()
  const items = useMemo(
    () => navGroupsFor(nav, user.role).flatMap((group) => group.items).filter((item) => item.path !== '/'),
    [nav, user.role],
  )
  if (items.length === 0) return null
  return (
    <section aria-labelledby="quick-links-heading" className="space-y-4">
      <h2 id="quick-links-heading" className="text-lg font-semibold tracking-tight">
        {DASHBOARD_TEXT.quickLinksHeading}
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <li key={item.path}>
            <Link to={item.path} className={cn(cardClasses({ interactive: true }), 'group flex h-full items-start gap-4 p-5')}>
              <IconTile icon={item.icon ?? FALLBACK_DASHBOARD_ICON} tint={accentOf(item)} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-fg">{item.label}</span>
                {item.description && <span className="mt-1 block text-sm text-fg-muted">{item.description}</span>}
              </span>
              <ArrowRightIcon
                aria-hidden="true"
                className="mt-1 size-4 shrink-0 text-fg-muted transition-transform group-hover:translate-x-0.5 group-hover:text-fg"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Home page: greeting, stat cards from `GET /dashboard` and links to what this user can open. */
export function DashboardPage({ appName, modules, nav, icons }: DashboardPageProps) {
  return (
    <div className="space-y-8">
      <Hero appName={appName} modules={modules} />
      <section aria-labelledby="stats-heading" className="space-y-4">
        <h2 id="stats-heading" className="text-lg font-semibold tracking-tight">
          {DASHBOARD_TEXT.statsHeading}
        </h2>
        <Stats icons={icons} />
      </section>
      <QuickLinks nav={nav} />
    </div>
  )
}
