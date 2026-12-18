import { useState } from 'react'

import { FormError } from '@/platform/auth/form.view'
import { Button, Checkbox, Modal } from '@/platform/ui'

import type { Week } from './calendar.api'
import { useCalendarExceptions, useCalendarSeries } from './calendar.hook'
import { CALENDAR_TEXT as T } from './calendar.messages'

export function SeriesDialog({ close, openExceptions }: { close: () => void; openExceptions: (id: number) => void }) {
  const [page, setPage] = useState(1)
  const query = useCalendarSeries(page)
  return (
    <Modal open onClose={close} title={T.series} description={T.exceptionHint}
      footer={<><Button variant="outline" onClick={() => setPage((current) => current - 1)} disabled={page === 1}>{T.previousPage}</Button><Button variant="outline" onClick={() => setPage((current) => current + 1)} disabled={!query.data || page >= query.data.totalPages}>{T.nextPage}</Button><Button variant="outline" onClick={close}>{T.cancel}</Button></>}>
      {query.isPending && <p>{T.loading}</p>}
      {query.isError && <><FormError error={query.error} /><Button onClick={() => void query.refetch()}>{T.retry}</Button></>}
      {query.data?.items.length === 0 && <p>{T.noSeries}</p>}
      <ul className="space-y-3">
        {query.data?.items.map((item) => <li key={item.id} className="flex items-center justify-between gap-3">
          <span className="break-words">{item.title} ({item.startDate})</span>
          <Button size="sm" variant="outline" onClick={() => openExceptions(item.id)}>{T.exceptions}</Button>
        </li>)}
      </ul>
    </Modal>
  )
}

export function WeekDialog({ week, close, save }: { week: Week; close: () => void; save: (week: Week) => Promise<void> }) {
  const [days, setDays] = useState(week.workingDays)
  const [version] = useState(week.version)
  const [error, setError] = useState<unknown>()
  const [pending, setPending] = useState(false)
  async function submit() {
    setPending(true)
    setError(undefined)
    try {
      await save({ workingDays: days, version })
      close()
    } catch (caught) {
      setError(caught)
    } finally {
      setPending(false)
    }
  }
  return (
    <Modal open onClose={close} busy={pending} title={T.workingDays} description={T.daysHint}
      footer={<><Button variant="outline" onClick={close} disabled={pending}>{T.cancel}</Button><Button onClick={() => void submit()} loading={pending}>{T.save}</Button></>}>
      <div className="space-y-3">
        <FormError error={error} />
        {T.weekdays.map((day, index) => <Checkbox key={day} label={day} checked={days.includes(index)} onChange={(e) => setDays((current) => e.target.checked ? [...current, index] : current.filter((value) => value !== index))} />)}
      </div>
    </Modal>
  )
}

export function ExceptionsDialog({ id, close }: { id: number; close: () => void }) {
  const { query, restore, refresh } = useCalendarExceptions(id)
  const pending = restore.isPending
  const snapshot = query.data
  const error = query.error ?? restore.error
  return (
    <Modal open onClose={close} busy={pending} title={T.exceptions} description={T.exceptionHint}
      footer={<Button variant="outline" onClick={close} disabled={pending}>{T.cancel}</Button>}>
      <FormError error={error} />
      {error && <Button variant="outline" onClick={refresh} disabled={query.isFetching || pending}>{T.refresh}</Button>}
      {query.isFetching && <p role="status">{T.loading}</p>}
      {snapshot?.items.length === 0 && <p>{T.noExceptions}</p>}
      <ul className="space-y-3">
        {snapshot?.items.map((item) => <li key={item.occurrenceDate} className="flex items-center justify-between gap-3">
          <span>{item.occurrenceDate} — {item.cancelled ? T.deleteOccurrence : `${item.startDate} – ${item.endDate}`}</span>
          <Button size="sm" variant="outline" disabled={pending || query.isFetching || Boolean(error)}
            onClick={() => restore.mutate({ original: item.occurrenceDate, version: snapshot.version })}>{T.restore}</Button>
        </li>)}
      </ul>
    </Modal>
  )
}
