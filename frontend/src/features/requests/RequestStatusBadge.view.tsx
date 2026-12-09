import { Badge, type Tone } from '@/platform/ui'

import type { RequestStatus } from './requests.api'
import { REQUESTS_TEXT } from './requests.messages'

const STATUS_TONES: Record<RequestStatus, Tone> = { pending: 'warning', approved: 'success', rejected: 'danger', cancelled: 'neutral' }

/** The status pill used by the list and the detail page. The text, not only the colour, says it. */
export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return (
    <Badge dot tone={STATUS_TONES[status]}>
      {REQUESTS_TEXT.statuses[status]}
    </Badge>
  )
}
