import { useState } from 'react'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { toastFailure } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { hasRole } from '@/platform/auth/roles'
import { Button, Card, CardBody, PageHeader, useConfirm, useToast } from '@/platform/ui'

import { ExceptionsDialog, SeriesDialog, WeekDialog } from './CalendarAdmin.view'
import * as api from './calendar.api'
import type { EventDraft, Occurrence } from './calendar.api'
import { useCalendar } from './calendar.hook'
import { CALENDAR_TEXT as T } from './calendar.messages'
import { EventDialog } from './EventDialog.view'

type Editor = { initial: EventDraft; save: (draft: EventDraft) => Promise<void>; occurrence: boolean }

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function monthDates(month: Date) {
  const year = month.getUTCFullYear()
  const index = month.getUTCMonth()
  const first = new Date(Date.UTC(year, index, 1))
  const last = new Date(Date.UTC(year, index + 1, 0))
  return { first, last, start: isoDate(first), end: isoDate(last) }
}

export default function CalendarPage() {
  const user = useCurrentUser()
  const admin = hasRole(user.role, 'ADMIN')
  const today = isoDate(new Date())
  const [month, setMonth] = useState(() => new Date(`${today.slice(0, 7)}-01T00:00:00Z`))
  const [selected, setSelected] = useState(today)
  const [editor, setEditor] = useState<Editor>()
  const [weekOpen, setWeekOpen] = useState(false)
  const [seriesOpen, setSeriesOpen] = useState(false)
  const [exceptions, setExceptions] = useState<number>()
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const confirm = useConfirm()
  const { first, last, start, end } = monthDates(month)
  const { query, refresh } = useCalendar(start, end)
  const items = query.data?.items ?? []
  const selectedItems = items.filter((item) => item.startDate <= selected && item.endDate >= selected)
  const offset = (first.getUTCDay() + 6) % 7
  const count = last.getUTCDate()
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(month)

  function navigate(amount: number) {
    const next = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + amount, 1))
    setMonth(next)
    setSelected(isoDate(next))
  }
  async function complete(operation: Promise<unknown>) {
    await operation
    await refresh()
    toast.success(T.saved)
  }
  function create() {
    setEditor({
      initial: { title: '', description: '', startDate: selected, endDate: selected, annual: false, nonWorking: false },
      occurrence: false,
      save: async (draft) => complete(api.createEvent(draft)),
    })
  }
  async function edit(item: Occurrence, one: boolean) {
    setBusy(true)
    try {
      if (one) {
        setEditor({
          initial: { title: item.title, description: item.description, startDate: item.startDate, endDate: item.endDate, annual: true, nonWorking: item.nonWorking },
          occurrence: true,
          save: async (draft) => complete(api.updateOccurrence(item, draft)),
        })
      } else {
        const event = await api.getEvent(item.id)
        const { title, description, startDate, endDate, annual, nonWorking } = event
        setEditor({ initial: { title, description, startDate, endDate, annual, nonWorking }, occurrence: false, save: async (draft) => complete(api.updateEvent(event.id, event.version, draft)) })
      }
    } catch (caught) {
      toastFailure(toast, caught)
    } finally {
      setBusy(false)
    }
  }
  async function remove(item: Occurrence, one: boolean) {
    if (!await confirm({ title: T.deleteTitle, message: T.deleteMessage, confirmLabel: one ? T.deleteOccurrence : T.deleteEvent })) return
    setBusy(true)
    try {
      await complete(one ? api.deleteOccurrence(item) : api.deleteEvent(item.id, item.version))
    } catch (caught) {
      toastFailure(toast, caught)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={T.nav} description={T.description} actions={admin && <>
        <Button variant="outline" onClick={() => setSeriesOpen(true)}>{T.series}</Button>
        <Button variant="outline" onClick={() => setWeekOpen(true)} disabled={!query.data}>{T.workingDays}</Button>
        <Button onClick={create}>{T.create}</Button>
      </>} />
      <p className="text-sm text-fg-muted">{T.publicHint}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => navigate(-1)}>{T.previous}</Button>
        <h2 className="min-w-40 text-center text-lg font-semibold" aria-live="polite">{monthLabel}</h2>
        <Button variant="outline" onClick={() => navigate(1)}>{T.next}</Button>
        <Button variant="ghost" onClick={() => { setMonth(new Date(`${today.slice(0, 7)}-01T00:00:00Z`)); setSelected(today) }}>{T.today}</Button>
      </div>
      {query.isError ? <div><FormError error={query.error} /><Button variant="outline" onClick={() => void query.refetch()}>{T.retry}</Button></div> : query.isPending ? <p>{T.loading}</p> : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
          <Card><CardBody>
            <div className="grid grid-cols-7 gap-1">
              {T.weekdays.map((day) => <div key={day} className="truncate text-center text-xs font-medium text-fg-muted" title={day}>{day.slice(0, 3)}</div>)}
              {Array.from({ length: offset }, (_, i) => <div key={`blank-${i}`} />)}
              {Array.from({ length: count }, (_, i) => {
                const date = `${start.slice(0, 8)}${String(i + 1).padStart(2, '0')}`
                const dayItems = items.filter((item) => item.startDate <= date && item.endDate >= date)
                const isClosed = !query.data.week.workingDays.includes((offset + i) % 7) || dayItems.some((item) => item.nonWorking)
                return <button key={date} type="button" aria-label={`${date}${isClosed ? `, ${T.nonWorking}` : ''}, ${dayItems.length} events`}
                  aria-pressed={selected === date} onClick={() => setSelected(date)}
                  className={`min-h-16 rounded border p-1 text-left text-sm hover:border-accent focus-visible:outline-2 focus-visible:outline-(--app-ring) ${selected === date ? 'border-accent bg-accent-quiet' : 'border-border'} ${isClosed ? 'text-fg-muted' : 'text-fg'}`}>
                  <span className="font-medium">{i + 1}</span>
                  {dayItems.length > 0 && <span className="block truncate text-xs">{dayItems.map((item) => item.title).join(', ')}</span>}
                </button>
              })}
            </div>
          </CardBody></Card>
          <Card><CardBody>
            <h2 className="font-semibold">{T.eventsFor} {selected}</h2>
            {selectedItems.length === 0 && <p className="mt-3 text-sm text-fg-muted">{T.noEvents}</p>}
            <ul className="mt-3 space-y-4">
              {selectedItems.map((item) => <li key={`${item.id}-${item.occurrenceDate}`} className="space-y-2 border-b border-border pb-3">
                <h3 className="font-medium break-words">{item.title}</h3>
                <p className="text-sm">{item.startDate} – {item.endDate}</p>
                <p className="text-sm text-fg-muted">{[item.annual && T.annual, item.nonWorking && T.nonWorking, item.exception && T.exception].filter(Boolean).join(' · ')}</p>
                {item.description && <p className="text-sm whitespace-pre-wrap break-words">{item.description}</p>}
                {admin && <div className="flex flex-wrap gap-2">
                  {item.annual && <Button size="sm" variant="outline" disabled={busy} onClick={() => void edit(item, true)}>{T.editOccurrence}</Button>}
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void edit(item, false)}>{item.annual ? T.editSeries : T.editEvent}</Button>
                  {item.annual && <Button size="sm" variant="outline" disabled={busy} onClick={() => void remove(item, true)}>{T.deleteOccurrence}</Button>}
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void remove(item, false)}>{item.annual ? T.deleteSeries : T.deleteEvent}</Button>
                  {item.annual && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setExceptions(item.id)}>{T.exceptions}</Button>}
                </div>}
              </li>)}
            </ul>
          </CardBody></Card>
        </div>
      )}
      {editor && <EventDialog initial={editor.initial} occurrence={editor.occurrence} onClose={() => setEditor(undefined)} onSave={editor.save} />}
      {weekOpen && query.data && <WeekDialog week={query.data.week} close={() => setWeekOpen(false)} save={async (week) => complete(api.updateWeek(week))} />}
      {seriesOpen && <SeriesDialog close={() => setSeriesOpen(false)} openExceptions={(id) => { setSeriesOpen(false); setExceptions(id) }} />}
      {exceptions !== undefined && <ExceptionsDialog id={exceptions} close={() => setExceptions(undefined)} changed={refresh} />}
    </div>
  )
}
