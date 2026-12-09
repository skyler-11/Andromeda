import { useEffect } from 'react'

import { Alert, Skeleton } from '@/platform/ui'
import { FormError } from '@/platform/auth/form.view'
import { PurgeFlow, type PurgeExport, type PurgeReviewProps } from '@/platform/system/PurgeFlow.view'

import { auditExportUrl } from './audit.api'
import { useAuditCountBefore, useAuditPurge } from './audit.hook'
import { AUDIT_RETENTION_TEXT as TEXT } from './audit.messages'

function AuditReview({ before, onReady }: PurgeReviewProps) {
  const count = useAuditCountBefore(before)
  const total = count.status === 'ready' ? count.data : 0
  useEffect(() => onReady(total > 0), [total, onReady])
  if (count.status === 'loading') return <Skeleton lines={1} label={TEXT.loading} />
  if (count.status === 'error') return <FormError error={count.error} />
  if (total === 0) return <Alert tone="info">{TEXT.nothing}</Alert>
  return (
    <div className="space-y-1 text-sm">
      <p className="font-medium text-fg">{TEXT.review(total)}</p>
      <p className="text-fg-muted">{TEXT.exportLimit}</p>
    </div>
  )
}

const exports = (before: string): PurgeExport[] => [
  { label: TEXT.exportCsv, url: auditExportUrl('csv', { until: before }) },
  { label: TEXT.exportXlsx, url: auditExportUrl('xlsx', { until: before }) },
]

/** The audit trail's three-step cleanup, shown in System health → Retention while the module is on. */
export default function AuditRetention() {
  const purge = useAuditPurge()

  async function remove(before: string, confirm: string) {
    const { data } = await purge.mutateAsync({ before, confirm })
    return TEXT.result(data.deleted)
  }

  return <PurgeFlow title={TEXT.title} description={TEXT.description} review={AuditReview} exports={exports} purge={remove} />
}
