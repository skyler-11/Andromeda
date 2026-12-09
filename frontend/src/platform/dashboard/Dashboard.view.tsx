import { ArrowRightIcon } from '@heroicons/react/20/solid'
import { CheckBadgeIcon } from '@heroicons/react/24/outline'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { errorMessage, errorReference } from '@/platform/auth/form'
import { navGroupsFor } from '@/platform/layout/nav'
import type { NavItem } from '@/platform/registry/registry'
import { Alert, Button, Card, cardClasses, cn, EmptyState, Skeleton } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import { bentoSpans } from './bento'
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

/** The Home hero: a brand moment (Apple): large type on a soft gradient of the brand colours. */
function Hero({ appName, modules }: Pick<DashboardPageProps, 'appName' | 'modules'>) {
  const user = useCurrentUser()
  // Read once per visit: the greeting should not change while the page is open.
  const [now] = useState(() => new Date())
  return (
    <section className="relative isolate overflow-hidden rounded-2xl border border-border bg-linear-120 from-(--app-hero-from) to-(--app-hero-to) px-6 py-10 motion-safe:animate-rise sm:px-10 sm:py-14">
      {/* Soft decorative light; the text never relies on it for contrast. */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-32 -right-24 -z-10 size-96 rounded-full bg-(--app-glow-1) blur-3xl" />
      <p className="text-sm font-medium text-accent">{appName}</p>
      <h1 className="mt-2 max-w-3xl text-hero text-fg">{DASHBOARD_TEXT.greeting(dayPart(now), user.displayName)}</h1>
      <p className="mt-3 max-w-2xl text-base text-fg-muted">{DASHBOARD_TEXT.subtitle}</p>
      <p className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
        <time dateTime={now.toISOString()}>{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</time>
        <span>{modules.length > 0 ? DASHBOARD_TEXT.modules(modules) : DASHBOARD_TEXT.noModules}</span>
      </p>
    </section>
  )
}

const SPAN_CLASSES = { 1: 'lg:col-span-1', 2: 'lg:col-span-2', 4: 'lg:col-span-4' } as const

function Stats({ icons }: Pick<DashboardPageProps, 'icons'>) {
  const { state, reload } = useDashboard()
  if (state.status === 'loading') {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy="true">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} label={DASHBOARD_TEXT.loading} className="h-36 [&>div]:h-full [&>div]:rounded-lg" />
        ))}
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <Alert tone="danger" role="alert" title={DASHBOARD_TEXT.loadFailed} reference={errorReference(state.error)}>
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
  // A bento grid: balanced rows of up to three cards, one of them wider, so every row is filled.
  const cells = bentoSpans(state.data.cards.length)
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {state.data.cards.map((card, index) => {
        const cell = cells[index] ?? { span: 1, featured: false }
        return (
          <StatCard
            key={card.key}
            card={card}
            icon={icons[card.key] ?? FALLBACK_DASHBOARD_ICON}
            featured={cell.featured}
            className={cn(SPAN_CLASSES[cell.span], cell.featured && 'max-lg:col-span-2')}
          />
        )
      })}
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
    <section aria-labelledby="quick-links-heading" className="space-y-3">
      <h2 id="quick-links-heading" className="text-section text-fg">
        {DASHBOARD_TEXT.quickLinksHeading}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon ?? FALLBACK_DASHBOARD_ICON
          return (
            <li key={item.path}>
              <Link to={item.path} className={cn(cardClasses({ interactive: true }), 'group flex h-full items-start gap-3 p-4')}>
                <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-fg-muted transition-colors group-hover:text-accent" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-fg">{item.label}</span>
                  {item.description && <span className="mt-0.5 block text-sm text-fg-muted">{item.description}</span>}
                </span>
                <ArrowRightIcon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-fg-muted transition-transform group-hover:translate-x-0.5 group-hover:text-fg"
                />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Home page: greeting, stat cards from `GET /dashboard` and links to what this user can open. */
export function DashboardPage({ appName, modules, nav, icons }: DashboardPageProps) {
  return (
    <div className="space-y-10">
      <Hero appName={appName} modules={modules} />
      <section aria-labelledby="stats-heading" className="space-y-3">
        <h2 id="stats-heading" className="text-section text-fg">
          {DASHBOARD_TEXT.statsHeading}
        </h2>
        <Stats icons={icons} />
      </section>
      <QuickLinks nav={nav} />
    </div>
  )
}
