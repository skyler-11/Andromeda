import { useState, type FormEvent } from 'react'

import { FormError } from '@/platform/auth/form.view'
import { Button, Checkbox, DateInput, Field, Input, Modal, Textarea } from '@/platform/ui'

import type { EventDraft } from './calendar.api'
import { CALENDAR_TEXT as T } from './calendar.messages'

type Props = {
  initial: EventDraft
  occurrence: boolean
  onClose: () => void
  onSave: (draft: EventDraft) => Promise<void>
}

export function EventDialog({ initial, occurrence, onClose, onSave }: Props) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<unknown>()
  const [invalid, setInvalid] = useState(false)
  const [pending, setPending] = useState(false)
  const edit = (patch: Partial<EventDraft>) => setDraft((current) => ({ ...current, ...patch }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    const start = Date.parse(`${draft.startDate}T00:00:00Z`)
    const end = Date.parse(`${draft.endDate}T00:00:00Z`)
    if (!draft.title.trim() || !Number.isFinite(start) || !Number.isFinite(end) || end < start || end - start >= 366 * 86400000) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setError(undefined)
    setPending(true)
    try {
      await onSave({ ...draft, title: draft.title.trim() })
      onClose()
    } catch (caught) {
      setError(caught)
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal open onClose={onClose} busy={pending} title={occurrence ? T.editOccurrence : T.editEvent}
      description={T.publicHint} onSubmit={submit}
      footer={<><Button variant="outline" onClick={onClose} disabled={pending}>{T.cancel}</Button><Button type="submit" loading={pending}>{T.save}</Button></>}>
      <div className="space-y-4">
        <FormError error={error} />
        {invalid && <FormError message={T.invalid} />}
        <Field label={T.title} required><Input required maxLength={150} value={draft.title} onChange={(e) => edit({ title: e.target.value })} /></Field>
        <Field label={T.details}><Textarea maxLength={2000} value={draft.description ?? ''} onChange={(e) => edit({ description: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={T.start} required><DateInput required value={draft.startDate} onChange={(e) => edit({ startDate: e.target.value })} /></Field>
          <Field label={T.end} required><DateInput required value={draft.endDate} onChange={(e) => edit({ endDate: e.target.value })} /></Field>
        </div>
        {!occurrence && <Checkbox label={T.repeat} checked={draft.annual} onChange={(e) => edit({ annual: e.target.checked })} />}
        <Checkbox label={T.closed} checked={draft.nonWorking} onChange={(e) => edit({ nonWorking: e.target.checked })} />
      </div>
    </Modal>
  )
}
