import { ArrowPathIcon, BellAlertIcon } from '@heroicons/react/20/solid'
import { Link } from 'react-router'

import { toastFailure } from '@/platform/auth/form'
import { Badge, Button, Card, CardBody, CardHeader, useCountUp, useToast, type Tint } from '@/platform/ui'

import {
  APDEX_TINTS,
  apdexRating,
  errorRateTint,
  formatApdex,
  formatLatency,
  formatPerMinute,
  formatRatio,
  hasTraffic,
  NO_VALUE,
} from './metrics.format'
import { MONITORING_TEXT } from './monitoring.messages'
import type { Dependency, Metrics, Signals } from './system.api'
import { SLOW_P95_MS } from './system.format'
import { useHealthChecks } from './system.hook'
import { systemTabSearch } from './system.tabs'

const TEXT = MONITORING_TEXT.signals
const DEPS = MONITORING_TEXT.dependencies

type Counted = { value: number; format: (value: number) => string }
type SignalCardProps = { label: string; value: string; hour: string; badge?: { tint: Tint; text: string }; count?: Counted }

/** Counts up to the number once when the card first shows; readers get the exact value. */
function CountedValue({ value, format }: Counted) {
  const shown = useCountUp(value, { decimals: 1 })
  return (
    <>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  )
}

function SignalCard({ label, value, hour, badge, count }: SignalCardProps) {
  return (
    <Card className="min-w-0 space-y-2 p-4 sm:p-5">
      <p className="text-sm font-medium text-fg-muted">{label}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-display text-xl font-bold text-fg tabular-nums sm:text-2xl">{count ? <CountedValue {...count} /> : value}</span>
        {badge && (
          <Badge dot tone={badge.tint}>
            {badge.text}
          </Badge>
        )}
      </div>
      <p className="text-xs text-fg-muted tabular-nums">{hour}</p>
    </Card>
  )
}

const rate = (signals: Signals) => (hasTraffic(signals) ? formatRatio(signals.errorRate) : NO_VALUE)

/** Requests per minute, error rate, p95 and Apdex for the last 5 minutes, with the hour's value beneath. */
export function SignalCards({ metrics }: { metrics: Metrics }) {
  const { recent, hour } = metrics
  const errorTint = hasTraffic(recent) ? errorRateTint(recent.errorRate) : undefined
  const rating = recent.apdex === null ? null : apdexRating(recent.apdex)
  return (
    <section aria-labelledby="signals-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="signals-heading" className="text-section text-fg">
          {TEXT.heading}
        </h2>
        <p className="text-xs text-fg-muted tabular-nums">{TEXT.inFlight(metrics.inFlight)}</p>
      </div>
      <div className="grid grid-cols-2 gap-item xl:grid-cols-4">
        <SignalCard
          label={TEXT.requests}
          value={formatPerMinute(recent.requestsPerMinute)}
          count={{ value: recent.requestsPerMinute, format: formatPerMinute }}
          hour={TEXT.hour(formatPerMinute(hour.requestsPerMinute))}
        />
        <SignalCard
          label={TEXT.errorRate}
          value={rate(recent)}
          hour={TEXT.hour(`${rate(hour)} · ${TEXT.errors(hour.errors)}`)}
          badge={errorTint && { tint: errorTint, text: TEXT.errors(recent.errors) }}
        />
        <SignalCard
          label={TEXT.p95}
          value={formatLatency(recent.p95Ms)}
          count={recent.p95Ms === null ? undefined : { value: recent.p95Ms, format: formatLatency }}
          hour={TEXT.hour(formatLatency(hour.p95Ms))}
          badge={recent.p95Ms !== null && recent.p95Ms >= SLOW_P95_MS ? { tint: 'warning', text: TEXT.slow } : undefined}
        />
        <SignalCard
          label={TEXT.apdex}
          value={formatApdex(recent.apdex)}
          hour={TEXT.hour(formatApdex(hour.apdex))}
          badge={rating ? { tint: APDEX_TINTS[rating], text: TEXT.apdexRatings[rating] } : { tint: 'neutral', text: TEXT.noTraffic }}
        />
      </div>
      <p className="text-xs text-fg-muted">{TEXT.hint(metrics.apdexThresholdMs)}</p>
    </section>
  )
}

/** A calm banner while alerts are open, linking to the Alerts tab (the alert email links there too). */
export function OpenAlertsBanner({ count }: { count: number }) {
  if (count <= 0) return null
  const text = MONITORING_TEXT.alertsBanner
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-warning-line bg-warning-wash px-4 py-3 text-sm">
      <BellAlertIcon aria-hidden="true" className="size-5 shrink-0 text-warning-soft-fg" />
      <p className="min-w-0 flex-1 text-fg">
        <span className="font-semibold">{text.title(count)}</span> <span className="text-fg-muted">{text.body}</span>
      </p>
      <Link to={{ search: systemTabSearch('alerts') }} className="font-medium text-accent underline-offset-2 hover:underline">
        {text.link}
      </Link>
    </div>
  )
}

function DependencyRow({ dependency }: { dependency: Dependency }) {
  const checked = new Date(dependency.checkedAt).toLocaleTimeString()
  return (
    <li className="space-y-1 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <Badge dot tone={dependency.up ? 'success' : 'danger'}>
          {dependency.up ? DEPS.up : DEPS.down}
        </Badge>
        <span className="font-medium text-fg">{dependency.name}</span>
        {dependency.critical ? (
          <Badge tone="secondary" title={DEPS.criticalHint}>
            {DEPS.critical}
          </Badge>
        ) : (
          <span className="text-xs text-fg-muted">{DEPS.optional}</span>
        )}
      </div>
      <p className="text-xs text-fg-muted tabular-nums">
        {dependency.latencyMs !== null && <span>{DEPS.latency(dependency.latencyMs)} · </span>}
        <time dateTime={dependency.checkedAt}>{DEPS.checkedAt(checked)}</time>
      </p>
      {dependency.error && <code className="block text-xs break-all text-danger-soft-fg">{dependency.error}</code>}
    </li>
  )
}

/** Latest result of each dependency check, critical first, with "Check now". */
export function DependenciesCard({ dependencies }: { dependencies: readonly Dependency[] }) {
  const checks = useHealthChecks()
  const toast = useToast()

  async function checkNow() {
    try {
      await checks.mutateAsync()
      toast.success(DEPS.checked)
    } catch (caught) {
      toastFailure(toast, caught)
    }
  }

  return (
    <Card>
      <CardHeader
        title={DEPS.title}
        description={DEPS.description}
        actions={
          <Button variant="outline" size="sm" icon={ArrowPathIcon} loading={checks.isPending} onClick={() => void checkNow()}>
            {DEPS.checkNow}
          </Button>
        }
      />
      <CardBody>
        {dependencies.length === 0 ? (
          <p className="text-sm text-fg-muted">{DEPS.empty}</p>
        ) : (
          <ul aria-label={DEPS.caption} className="divide-y divide-border text-sm">
            {dependencies.map((dependency) => (
              <DependencyRow key={dependency.name} dependency={dependency} />
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}
