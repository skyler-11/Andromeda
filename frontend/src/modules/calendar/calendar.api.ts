import { api, unwrap } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type CalendarData = components['schemas']['CalendarOut']
export type CalendarEvent = components['schemas']['EventOut']
export type EventDraft = components['schemas']['EventCreate']
export type Occurrence = components['schemas']['OccurrenceOut']
export type Exception = components['schemas']['ExceptionOut']
export type Week = components['schemas']['WeekOut']

export function listSeries(page: number, signal: AbortSignal) {
  return unwrap(api.GET('/api/v1/calendar/series', { params: { query: { page } }, signal }))
}

export function getCalendar(start: string, end: string, signal: AbortSignal): Promise<CalendarData> {
  return unwrap(api.GET('/api/v1/calendar', { params: { query: { start, end } }, signal }))
}

export function getEvent(id: number, signal?: AbortSignal): Promise<CalendarEvent> {
  return unwrap(api.GET('/api/v1/calendar/events/{event_id}', { params: { path: { event_id: id } }, signal }))
}

export function createEvent(body: EventDraft) {
  return unwrap(api.POST('/api/v1/calendar/events', { body }))
}

export function updateEvent(id: number, version: number, body: EventDraft) {
  return unwrap(api.PUT('/api/v1/calendar/events/{event_id}', { params: { path: { event_id: id } }, body: { ...body, version } }))
}

export function deleteEvent(id: number, version: number) {
  return unwrap(api.DELETE('/api/v1/calendar/events/{event_id}', { params: { path: { event_id: id }, query: { version } } }))
}

export function updateOccurrence(item: Occurrence, body: EventDraft) {
  return unwrap(api.PUT('/api/v1/calendar/events/{event_id}/occurrences/{original}', {
    params: { path: { event_id: item.id, original: item.occurrenceDate } },
    body: { title: body.title, description: body.description, startDate: body.startDate, endDate: body.endDate, nonWorking: body.nonWorking, version: item.version },
  }))
}

export function deleteOccurrence(item: Occurrence) {
  return unwrap(api.DELETE('/api/v1/calendar/events/{event_id}/occurrences/{original}', {
    params: { path: { event_id: item.id, original: item.occurrenceDate }, query: { version: item.version } },
  }))
}

export function listExceptions(id: number, signal: AbortSignal): Promise<Exception[]> {
  return unwrap(api.GET('/api/v1/calendar/events/{event_id}/exceptions', { params: { path: { event_id: id } }, signal }))
}

export function restoreOccurrence(id: number, original: string, version: number) {
  return unwrap(api.DELETE('/api/v1/calendar/events/{event_id}/exceptions/{original}', {
    params: { path: { event_id: id, original }, query: { version } },
  }))
}

export function updateWeek(body: Week) {
  return unwrap(api.PUT('/api/v1/calendar/week', { body }))
}
