import { ClipboardDocumentIcon } from '@heroicons/react/20/solid'

import { Badge, Button, Modal, useToast } from '@/platform/ui'

import type { AuditEvent } from './audit.api'
import { formatDateTime } from './audit.dates'
import { AUDIT_TEXT } from './audit.messages'

type Props = { event: AuditEvent | null; onClose: () => void }

/** Every recorded field of one event, including `details` and a copyable request ID. */
export function AuditEventDetails({ event, onClose }: Props) {
  const toast = useToast()
  const text = AUDIT_TEXT.details

  async function copyRequestId(requestId: string) {
    try {
      await navigator.clipboard.writeText(requestId)
      toast.success(text.copied)
    } catch {
      toast.error(text.copyFailed)
    }
  }

  const details = Object.entries(event?.details ?? {})
  return (
    <Modal
      open={event !== null}
      onClose={onClose}
      size="lg"
      title={event ? text.title(event.id) : ''}
      description={event && `${formatDateTime(event.occurredAt)} - ${event.action}`}
      footer={
        <Button variant="outline" onClick={onClose}>
          {text.close}
        </Button>
      }
    >
      {event && (
        <div className="space-y-4 text-sm">
          <Badge tone={event.outcome === 'success' ? 'success' : 'danger'}>{AUDIT_TEXT.outcomes[event.outcome]}</Badge>
          {details.length === 0 ? (
            <p className="text-fg-muted">{text.empty}</p>
          ) : (
            <dl className="grid grid-cols-[minmax(0,10rem)_1fr] gap-x-4 gap-y-2">
              {details.map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="font-medium break-words text-fg-muted">{key}</dt>
                  <dd className="font-mono break-all">{value === null ? AUDIT_TEXT.none : String(value)}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <span className="font-medium text-fg-muted">{text.requestId}</span>
            <code className="rounded bg-inset px-2 py-1 text-code break-all">{event.requestId ?? AUDIT_TEXT.none}</code>
            {event.requestId && (
              <Button variant="ghost" size="sm" icon={ClipboardDocumentIcon} onClick={() => void copyRequestId(event.requestId ?? '')}>
                {text.copy}
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
