import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { envelope, errorResponse, stubApi } from '@/test/api'
import { renderPage } from '@/test/render'

import CalendarPage from './Calendar.view'
import { WeekDialog } from './CalendarAdmin.view'

const today = new Date().toISOString().slice(0, 10)
const week = { workingDays: [0, 1, 2, 3, 4], version: 1 }
const occurrence = {
  id: 1, occurrenceDate: today, title: 'Shared holiday', description: 'Office closed',
  startDate: today, endDate: today, annual: true, nonWorking: true, exception: false, version: 1,
}

describe('shared calendar', () => {
  it('shows shared events to users without administration controls', async () => {
    stubApi({ '/api/v1/calendar': envelope({ items: [occurrence], week }) })
    renderPage(<CalendarPage />, { role: 'USER' })
    expect(await screen.findByRole('heading', { name: 'Shared holiday' })).toBeInTheDocument()
    expect(screen.getByText('Office closed')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add event' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit series' })).not.toBeInTheDocument()
  })

  it('creates a shared date and refreshes the calendar', async () => {
    let items: typeof occurrence[] = []
    let sent: unknown
    stubApi({
      '/api/v1/calendar': () => envelope({ items, week }),
      '/api/v1/calendar/events': async (request) => {
        sent = await request.json()
        items = [occurrence]
        return envelope(occurrence)
      },
    })
    renderPage(<CalendarPage />)
    await screen.findByText('No events on this day.')
    await userEvent.click(screen.getByRole('button', { name: 'Add event' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Title'), 'Shared holiday')
    await userEvent.click(within(dialog).getByLabelText('Repeat every year'))
    await userEvent.click(within(dialog).getByLabelText('Mark as non-working'))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent).toMatchObject({ title: 'Shared holiday', startDate: today, endDate: today, annual: true, nonWorking: true }))
    expect(await screen.findByRole('heading', { name: 'Shared holiday' })).toBeInTheDocument()
  })

  it('retains the draft and reports a failed save', async () => {
    stubApi({
      '/api/v1/calendar': envelope({ items: [], week }),
      '/api/v1/calendar/events': () => errorResponse(409, 'CALENDAR_CONFLICT', 'Please refresh'),
    })
    renderPage(<CalendarPage />)
    await screen.findByText('No events on this day.')
    await userEvent.click(screen.getByRole('button', { name: 'Add event' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Title'), 'My event')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByText('Please refresh')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Title')).toHaveValue('My event')
  })

  it('keeps the original working week version if polling refreshes an open draft', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const close = vi.fn()
    const { rerender } = render(<WeekDialog week={week} close={close} save={save} />)
    await userEvent.click(screen.getByLabelText('Monday'))
    rerender(<WeekDialog week={{ workingDays: [0, 1], version: 2 }} close={close} save={save} />)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(save).toHaveBeenCalledWith({ workingDays: [1, 2, 3, 4], version: 1 })
  })

  it('restores only the reviewed version and requires a fresh review after a conflict', async () => {
    let version = 1
    const submitted: string[] = []
    stubApi({
      '/api/v1/calendar': envelope({ items: [occurrence], week }),
      '/api/v1/calendar/events/1': () => envelope({ ...occurrence, version }),
      '/api/v1/calendar/events/1/exceptions': () => envelope([
        { occurrenceDate: today, cancelled: version === 1, startDate: today, endDate: today },
      ]),
      [`/api/v1/calendar/events/1/exceptions/${today}`]: (request) => {
        const sent = new URL(request.url).searchParams.get('version')
        submitted.push(String(sent))
        return sent === String(version) ? envelope(true) : errorResponse(409, 'CONFLICT', 'The event changed. Refresh and try again.')
      },
    })
    renderPage(<CalendarPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Manage exceptions' }))
    const dialog = within(await screen.findByRole('dialog'))
    const restore = await dialog.findByRole('button', { name: 'Restore' })
    version = 2
    await userEvent.click(restore)
    expect(await dialog.findByText('The event changed. Refresh and try again.')).toBeInTheDocument()
    expect(restore).toBeDisabled()
    expect(submitted).toEqual(['1'])
    await userEvent.click(dialog.getByRole('button', { name: 'Refresh' }))
    expect(await dialog.findByText(`${today} — ${today} – ${today}`)).toBeInTheDocument()
    expect(submitted).toEqual(['1'])
  })

  it('lets administrators find and restore a cancelled occurrence', async () => {
    let restored = false
    stubApi({
      '/api/v1/calendar': () => envelope({ items: restored ? [occurrence] : [], week }),
      '/api/v1/calendar/series': envelope({ items: [{ ...occurrence }], page: 1, totalPages: 1 }),
      '/api/v1/calendar/events/1': envelope(occurrence),
      '/api/v1/calendar/events/1/exceptions': () => envelope(restored ? [] : [{ occurrenceDate: today, cancelled: true, startDate: null, endDate: null }]),
      [`/api/v1/calendar/events/1/exceptions/${today}`]: () => {
        restored = true
        return envelope(true)
      },
    })
    renderPage(<CalendarPage />)
    await screen.findByText('No events on this day.')
    await userEvent.click(screen.getByRole('button', { name: 'Recurring events' }))
    const series = await screen.findByRole('dialog', { name: 'Recurring events' })
    await userEvent.click(await within(series).findByRole('button', { name: 'Manage exceptions' }))
    const exceptions = await screen.findByRole('dialog', { name: 'Manage exceptions' })
    await userEvent.click(await within(exceptions).findByRole('button', { name: 'Restore' }))
    expect(await within(exceptions).findByText('There are no changed or deleted occurrences.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Shared holiday' })).toBeInTheDocument()
  })
})
