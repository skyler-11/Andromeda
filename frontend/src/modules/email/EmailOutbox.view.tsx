import { ArrowPathIcon, PaperAirplaneIcon } from '@heroicons/react/20/solid'
import { useState } from 'react'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { toastFailure } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { ControlCenterPageHeader } from '@/platform/control-center/ControlCenterPageHeader.view'
import {
  Badge,
  Button,
  Card,
  CardBody,
  DataTable,
  Field,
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
  {
    key: 'recipients',
    header: EMAIL_TEXT.columns.recipientsAndSubject,
    cell: (item) => (
      <span className="block min-w-0">
        <span className="block">{item.recipients.join(', ')}</span>
        <span className="block text-xs text-fg-muted"><span className="sr-only">{EMAIL_TEXT.columns.subject}: </span>{item.subject}</span>
      </span>
    ),
  },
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
      toastFailure(toast, caught)
    } finally {
      setRetrying(null)
    }
  }

  return (
    <div className="space-y-6">
      <ControlCenterPageHeader
        title={EMAIL_TEXT.title}
        description={EMAIL_TEXT.description}
        actions={
          <Button icon={PaperAirplaneIcon} onClick={() => setTestOpen(true)}>
            {EMAIL_TEXT.test.button}
          </Button>
        }
      />
      <Card className="overflow-hidden">
        <CardBody>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-section text-fg">{EMAIL_TEXT.caption}</h2>
              <p className="mt-1 text-sm text-fg-muted">{EMAIL_TEXT.outboxDescription}</p>
            </div>
            <div className="w-full sm:w-44">
              <Field label={EMAIL_TEXT.statusFilter}>
                <Select
                  value={outbox.status ?? ''}
                  onChange={(event) => outbox.filterStatus(asStatus(event.target.value))}
                  options={STATUS_OPTIONS}
                />
              </Field>
            </div>
          </div>
        </CardBody>
        {list.status === 'error' ? (
          <div className="space-y-2 border-t border-border p-4">
            <FormError error={list.error} />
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
            updating={outbox.updating}
            loadingLabel={EMAIL_TEXT.loading}
            empty={EMAIL_TEXT.empty}
            className="rounded-none border-x-0 border-b-0"
            actions={(item) =>
              item.status === 'failed' && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={ArrowPathIcon}
                  aria-label={EMAIL_TEXT.retry.label(item.subject)}
                  loading={retrying === item.id}
                  disabled={retrying !== null || outbox.updating}
                  onClick={() => void retry(item)}
                >
                  {EMAIL_TEXT.retry.button}
                </Button>
              )
            }
          />
        )}
        {page && page.totalPages > 0 && (
          <div className="border-t border-border p-4">
            <Pagination
              page={page.page}
              totalPages={page.totalPages}
              total={page.total}
              itemLabel={EMAIL_TEXT.itemLabel}
              disabled={outbox.updating}
              onPageChange={outbox.goToPage}
            />
          </div>
        )}
      </Card>
      {testOpen && (
        <SendTestEmail open defaultAddress={user.email ?? ''} onClose={() => setTestOpen(false)} send={outbox.sendTest} />
      )}
    </div>
  )
}
