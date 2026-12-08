import { ClipboardDocumentListIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'

import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import {
  Badge,
  Button,
  Card,
  CardBody,
  DataTable,
  DateInput,
  Field,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  type Column,
} from '@/platform/ui'

import type { AuditEvent } from './audit.api'
import { formatDateTime } from './audit.dates'
import { useAuditLog, type AuditFilters } from './audit.hook'
import { AUDIT_TEXT } from './audit.messages'
import { AuditEventDetails } from './AuditEventDetails.view'

const none = AUDIT_TEXT.none

const COLUMNS: Column<AuditEvent>[] = [
  {
    key: 'time',
    header: AUDIT_TEXT.columns.time,
    rowHeader: true,
    className: 'whitespace-nowrap',
    cell: (event) => <time dateTime={event.occurredAt}>{formatDateTime(event.occurredAt)}</time>,
  },
  { key: 'action', header: AUDIT_TEXT.columns.action, cell: (event) => <code>{event.action}</code> },
  {
    key: 'outcome',
    header: AUDIT_TEXT.columns.outcome,
    cell: (event) => (
      <Badge dot tone={event.outcome === 'success' ? 'success' : 'danger'}>{AUDIT_TEXT.outcomes[event.outcome]}</Badge>
    ),
  },
  { key: 'actor', header: AUDIT_TEXT.columns.actor, cell: (event) => event.actorUsername ?? none },
  {
    key: 'target',
    header: AUDIT_TEXT.columns.target,
    cell: (event) => (event.targetType ? `${event.targetType}#${event.targetId ?? none}` : none),
  },
  { key: 'clientIp', header: AUDIT_TEXT.columns.clientIp, cell: (event) => event.clientIp ?? none },
]

const OUTCOME_OPTIONS = [
  { value: '', label: AUDIT_TEXT.filters.allOutcomes },
  { value: 'success', label: AUDIT_TEXT.outcomes.success },
  { value: 'failure', label: AUDIT_TEXT.outcomes.failure },
]

function asOutcome(value: string): AuditFilters['outcome'] {
  return value === 'success' || value === 'failure' ? value : ''
}

export function AuditLogPage() {
  const audit = useAuditLog()
  const [actorText, setActorText] = useState(audit.filters.actor)
  const [selected, setSelected] = useState<AuditEvent | null>(null)
  const { filters, list } = audit
  const page = list.status === 'ready' ? list.data : undefined
  const listError = list.status === 'error' && !audit.rangeInvalid ? list.error : undefined
  const hasFilters = Object.values(filters).some(Boolean)

  function clearFilters() {
    setActorText('')
    audit.clearFilters()
  }

  return (
    <div className="space-y-6">
      <PageHeader title={AUDIT_TEXT.title} description={AUDIT_TEXT.description} icon={ClipboardDocumentListIcon} tint="secondary" />
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label={AUDIT_TEXT.filters.action}>
            <Select
              value={filters.action}
              onChange={(event) => audit.setFilters({ action: event.target.value })}
              options={[
                { value: '', label: AUDIT_TEXT.filters.allActions },
                ...audit.actions.map((action) => ({ value: action, label: action })),
              ]}
            />
          </Field>
          <Field label={AUDIT_TEXT.filters.outcome}>
            <Select
              value={filters.outcome}
              onChange={(event) => audit.setFilters({ outcome: asOutcome(event.target.value) })}
              options={OUTCOME_OPTIONS}
            />
          </Field>
          <Field label={AUDIT_TEXT.filters.actor}>
            <SearchInput
              value={actorText}
              onChange={setActorText}
              onSearch={(actor) => audit.setFilters({ actor })}
              placeholder={AUDIT_TEXT.filters.actorPlaceholder}
              maxLength={150}
            />
          </Field>
          <Field label={AUDIT_TEXT.filters.from} id="audit-from">
            <DateInput
              value={filters.from}
              onChange={(event) => audit.setFilters({ from: event.target.value })}
              aria-invalid={audit.rangeInvalid || undefined}
              aria-describedby={audit.rangeInvalid ? 'audit-to-error' : undefined}
            />
          </Field>
          <Field label={AUDIT_TEXT.filters.to} id="audit-to" error={audit.rangeInvalid ? AUDIT_TEXT.invalidRange : undefined}>
            <DateInput value={filters.to} onChange={(event) => audit.setFilters({ to: event.target.value })} />
          </Field>
        </CardBody>
        {hasFilters && (
          <div className="flex justify-end border-t border-border px-5 py-3">
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              {AUDIT_TEXT.filters.clear}
            </Button>
          </div>
        )}
      </Card>
      {listError !== undefined ? (
        <div className="space-y-2">
          <FormError message={errorMessage(listError)} />
          <Button variant="outline" onClick={audit.reload}>
            {AUDIT_TEXT.retry}
          </Button>
        </div>
      ) : (
        <DataTable
          caption={AUDIT_TEXT.caption}
          columns={COLUMNS}
          rows={page?.items ?? []}
          rowKey={(event) => event.id}
          loading={list.status === 'loading'}
          loadingLabel={AUDIT_TEXT.loading}
          empty={audit.rangeInvalid ? AUDIT_TEXT.invalidRange : AUDIT_TEXT.empty}
          actions={(event) => (
            <Button variant="ghost" size="sm" aria-label={AUDIT_TEXT.details.open(event.id)} onClick={() => setSelected(event)}>
              {AUDIT_TEXT.details.button}
            </Button>
          )}
        />
      )}
      {page && page.totalPages > 0 && (
        <Pagination
          page={page.page}
          totalPages={page.totalPages}
          total={page.total}
          itemLabel={AUDIT_TEXT.itemLabel}
          onPageChange={audit.goToPage}
        />
      )}
      <AuditEventDetails event={selected} onClose={() => setSelected(null)} />
    </div>
  )
}
