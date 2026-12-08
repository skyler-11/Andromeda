import { ArrowPathIcon, PaperAirplaneIcon } from '@heroicons/react/20/solid'
import { EnvelopeIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import {
  Badge,
  Button,
  Card,
  CardBody,
  DataTable,
  Field,
  PageHeader,
  Pagination,
  Select,
  Tooltip,
  useConfirm,
  useToast,
  type Column,
  type Tone,
} from '@/platform/ui'

import type { OutboxItem, OutboxStatus } from './email.api'
import { useOutbox } from './email.hook'
import { EMAIL_TEXT } from './email.messages'
import { SendTestEmail } from './SendTestEmail.view'

const STATUS_TONES: Record<OutboxStatus, Tone> = { pending: 'info', sent: 'success', failed: 'danger' }

const formatTime = (iso: string) => new Date(iso).toLocaleString()

function schedule(item: OutboxItem): string {
  if (item.status === 'sent' && item.sentAt) return EMAIL_TEXT.sentAt(formatTime(item.sentAt))
  if (item.status === 'pending') return EMAIL_TEXT.nextAttempt(formatTime(item.nextAttemptAt))
  return EMAIL_TEXT.none
}

const COLUMNS: Column<OutboxItem>[] = [
  {
    key: 'created',
    header: EMAIL_TEXT.columns.created,
    rowHeader: true,
    className: 'whitespace-nowrap',
    cell: (item) => <time dateTime={item.createdAt}>{formatTime(item.createdAt)}</time>,
  },
  { key: 'recipients', header: EMAIL_TEXT.columns.recipients, cell: (item) => item.recipients.join(', ') },
  { key: 'subject', header: EMAIL_TEXT.columns.subject, cell: (item) => item.subject },
  {
    key: 'status',
    header: EMAIL_TEXT.columns.status,
    cell: (item) => <Badge dot tone={STATUS_TONES[item.status]}>{EMAIL_TEXT.statuses[item.status]}</Badge>,
  },
  { key: 'attempts', header: EMAIL_TEXT.columns.attempts, cell: (item) => item.attempts },
  { key: 'schedule', header: EMAIL_TEXT.columns.schedule, cell: schedule },
  {
    key: 'lastError',
    header: EMAIL_TEXT.columns.lastError,
    // Truncation is visual only: screen readers get the full text; the tooltip shows it on hover/focus.
    cell: (item) =>
      item.lastError ? (
        <Tooltip content={item.lastError} placement="bottom">
          <span tabIndex={0} className="block max-w-40 truncate rounded">
            {item.lastError}
          </span>
        </Tooltip>
      ) : (
        EMAIL_TEXT.none
      ),
  },
]

const STATUS_OPTIONS = [
  { value: '', label: EMAIL_TEXT.allStatuses },
  ...(['pending', 'sent', 'failed'] as const).map((status) => ({ value: status, label: EMAIL_TEXT.statuses[status] })),
]

function asStatus(value: string): OutboxStatus | undefined {
  return value === 'pending' || value === 'sent' || value === 'failed' ? value : undefined
}

export function EmailOutboxPage() {
  const user = useCurrentUser()
  const outbox = useOutbox()
  const toast = useToast()
  const confirm = useConfirm()
  const [testOpen, setTestOpen] = useState(false)
  const [retrying, setRetrying] = useState<number | null>(null)
  const { list } = outbox
  const page = list.status === 'ready' ? list.data : undefined

  async function retry(item: OutboxItem) {
    const confirmed = await confirm({
      title: EMAIL_TEXT.retry.title,
      message: EMAIL_TEXT.retry.message(item.subject, item.recipients.join(', ')),
      confirmLabel: EMAIL_TEXT.retry.confirm,
    })
    if (!confirmed) return
    setRetrying(item.id)
    try {
      await outbox.retry(item.id)
      toast.success(EMAIL_TEXT.retry.queued)
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setRetrying(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={EMAIL_TEXT.title}
        description={EMAIL_TEXT.description}
        icon={EnvelopeIcon}
        tint="secondary"
        actions={
          <Button icon={PaperAirplaneIcon} onClick={() => setTestOpen(true)}>
            {EMAIL_TEXT.test.button}
          </Button>
        }
      />
      <Card className="sm:max-w-sm">
        <CardBody>
          <Field label={EMAIL_TEXT.statusFilter}>
            <Select
              value={outbox.status ?? ''}
              onChange={(event) => outbox.filterStatus(asStatus(event.target.value))}
              options={STATUS_OPTIONS}
            />
          </Field>
        </CardBody>
      </Card>
      {list.status === 'error' ? (
        <div className="space-y-2">
          <FormError message={errorMessage(list.error)} />
          <Button variant="outline" onClick={outbox.reload}>
            {EMAIL_TEXT.retryList}
          </Button>
        </div>
      ) : (
        <DataTable
          caption={EMAIL_TEXT.caption}
          columns={COLUMNS}
          rows={page?.items ?? []}
          rowKey={(item) => item.id}
          loading={list.status === 'loading'}
          loadingLabel={EMAIL_TEXT.loading}
          empty={EMAIL_TEXT.empty}
          actions={(item) =>
            item.status === 'failed' && (
              <Button
                variant="ghost"
                size="sm"
                icon={ArrowPathIcon}
                aria-label={EMAIL_TEXT.retry.label(item.subject)}
                loading={retrying === item.id}
                disabled={retrying !== null}
                onClick={() => void retry(item)}
              >
                {EMAIL_TEXT.retry.button}
              </Button>
            )
          }
        />
      )}
      {page && page.totalPages > 0 && (
        <Pagination
          page={page.page}
          totalPages={page.totalPages}
          total={page.total}
          itemLabel={EMAIL_TEXT.itemLabel}
          onPageChange={outbox.goToPage}
        />
      )}
      {testOpen && (
        <SendTestEmail open defaultAddress={user.email ?? ''} onClose={() => setTestOpen(false)} send={outbox.sendTest} />
      )}
    </div>
  )
}
