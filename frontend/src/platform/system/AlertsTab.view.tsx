import { CheckCircleIcon } from '@heroicons/react/20/solid'
import { BellSlashIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'

import { toastFailure } from '@/platform/auth/form'
import { Alert, Badge, Button, Card, DataTable, EmptyState, Pagination, RadioGroup, useToast, type Column } from '@/platform/ui'

import { MONITORING_TEXT } from './monitoring.messages'
import { alertName } from './metrics.format'
import { RemoteSection } from './RemoteSection.view'
import type { AlertStatusFilter, OpsAlert } from './system.api'
import { useAcknowledgeAlert, useAlerts } from './system.hook'

const TEXT = MONITORING_TEXT.alerts
const EMAIL_MODULE = 'email'

const when = (iso: string) => new Date(iso).toLocaleString()

const STATUS_OPTIONS = [
  { value: 'open', label: TEXT.open },
  { value: 'all', label: TEXT.all },
]

function columns(acknowledge: (alert: OpsAlert) => void, pendingId: number | null): Column<OpsAlert>[] {
  return [
    {
      key: 'severity',
      header: TEXT.columns.severity,
      cell: (alert) => (
        <Badge dot tone={alert.severity === 'critical' ? 'danger' : 'warning'}>
          {TEXT.severities[alert.severity]}
        </Badge>
      ),
    },
    {
      key: 'alert',
      header: TEXT.columns.alert,
      rowHeader: true,
      cell: (alert) => (
        <div className="min-w-56 space-y-0.5">
          <p className="font-semibold text-fg">{alertName(alert)}</p>
          <p className="font-normal text-fg-muted">{alert.message}</p>
        </div>
      ),
    },
    {
      key: 'value',
      header: TEXT.columns.value,
      className: 'whitespace-nowrap tabular-nums max-md:hidden',
      cell: (alert) => alert.value ?? '–',
    },
    { key: 'opened', header: TEXT.columns.opened, className: 'whitespace-nowrap', cell: (alert) => <time dateTime={alert.openedAt}>{when(alert.openedAt)}</time> },
    {
      key: 'lastSeen',
      header: TEXT.columns.lastSeen,
      className: 'whitespace-nowrap max-lg:hidden',
      cell: (alert) => <time dateTime={alert.lastSeenAt}>{when(alert.lastSeenAt)}</time>,
    },
    {
      key: 'status',
      header: TEXT.columns.status,
      className: 'whitespace-nowrap',
      cell: (alert) =>
        alert.status === 'open' ? (
          <Badge tone="info">{TEXT.statuses.open}</Badge>
        ) : (
          <div className="space-y-0.5">
            <Badge tone="neutral">{TEXT.statuses.resolved}</Badge>
            {alert.resolvedAt && <p className="text-xs text-fg-muted">{TEXT.resolvedAt(when(alert.resolvedAt))}</p>}
          </div>
        ),
    },
    {
      key: 'acknowledged',
      header: TEXT.columns.acknowledged,
      cell: (alert) =>
        alert.acknowledgedAt ? (
          <span className="text-sm">{TEXT.acknowledgedBy(alert.acknowledgedBy ?? '–', when(alert.acknowledgedAt))}</span>
        ) : alert.status === 'open' ? (
          <Button
            variant="outline"
            size="sm"
            icon={CheckCircleIcon}
            loading={pendingId === alert.id}
            aria-label={TEXT.acknowledgeLabel(alertName(alert))}
            onClick={() => acknowledge(alert)}
          >
            {TEXT.acknowledge}
          </Button>
        ) : (
          <span className="text-fg-muted">{TEXT.notAcknowledged}</span>
        ),
    },
  ]
}

/** Who gets alert emails, or what is needed for anyone to get them. */
function NotifyNote({ notify, emailEnabled }: { notify: readonly string[]; emailEnabled: boolean }) {
  if (notify.length > 0 && !emailEnabled) {
    return (
      <Alert tone="warning" title={TEXT.notifyTitle}>
        {TEXT.notifyNeedsEmail(notify)}
      </Alert>
    )
  }
  return (
    <Alert tone="info" title={TEXT.notifyTitle}>
      {notify.length > 0 ? TEXT.notify(notify) : TEXT.notifyNone}
    </Alert>
  )
}

/** System health → Alerts: open (default) or all alerts, newest problems first, with Acknowledge. */
export function AlertsTab({ modules }: { modules: readonly string[] }) {
  const [status, setStatus] = useState<AlertStatusFilter>('open')
  const [page, setPage] = useState(1)
  const remote = useAlerts(status, page)
  const acknowledge = useAcknowledgeAlert()
  const toast = useToast()
  const [pendingId, setPendingId] = useState<number | null>(null)

  async function acknowledgeOne(alert: OpsAlert) {
    setPendingId(alert.id)
    try {
      toast.success((await acknowledge.mutateAsync(alert.id)).message)
    } catch (caught) {
      toastFailure(toast, caught)
    } finally {
      setPendingId(null)
    }
  }

  function changeStatus(value: string) {
    setStatus(value === 'all' ? 'all' : 'open')
    setPage(1)
  }

  return (
    <div className="space-y-5">
      <RadioGroup legend={TEXT.show} name="alert-status" orientation="horizontal" options={STATUS_OPTIONS} value={status} onChange={changeStatus} />
      <RemoteSection remote={remote}>
        {(data) => (
          <div className="space-y-4">
            {data.items.length === 0 ? (
              <Card>
                <EmptyState
                  icon={BellSlashIcon}
                  tint={status === 'open' ? 'success' : 'neutral'}
                  title={status === 'open' ? TEXT.emptyOpenTitle : TEXT.emptyAllTitle}
                  description={status === 'open' ? TEXT.emptyOpenDescription : TEXT.emptyAllDescription}
                />
              </Card>
            ) : (
              <>
                <p className="text-sm text-fg-muted">{TEXT.acknowledgeHint}</p>
                <DataTable
                  caption={TEXT.caption}
                  columns={columns((alert) => void acknowledgeOne(alert), pendingId)}
                  rows={data.items}
                  rowKey={(alert) => alert.id}
                />
              </>
            )}
            {data.totalPages > 1 && (
              <Pagination page={data.page} totalPages={data.totalPages} total={data.total} itemLabel={TEXT.itemLabel} onPageChange={setPage} />
            )}
            <NotifyNote notify={data.notify} emailEnabled={modules.includes(EMAIL_MODULE)} />
          </div>
        )}
      </RemoteSection>
    </div>
  )
}
