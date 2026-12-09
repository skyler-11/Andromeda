import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  installErrorReporting,
  MAX_REPORTS_PER_PAGE,
  reportClientError,
  setReportingAppVersion,
} from './reporting'

type Report = { kind: string; message: string; path: string; stack: string | null; appVersion: string | null }

let fetchMock: ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>>
let uninstall: () => void = () => undefined

const reports = async () =>
  Promise.all(fetchMock.mock.calls.map(async ([request]) => (await request.clone().json()) as Report))

beforeEach(() => {
  fetchMock = vi.fn(async () => new Response('{}', { status: 202 }))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  uninstall()
})

describe('browser error reports', () => {
  it('posts the error with keepalive, a reference as X-Request-ID and the app version', async () => {
    setReportingAppVersion('1.4.0')
    const error = new Error('boom')
    const reference = reportClientError('render', error)

    expect(reference).toMatch(/^web-[0-9a-f]{24}$/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const request = fetchMock.mock.calls[0]?.[0] as Request
    expect(new URL(request.url).pathname).toBe('/api/v1/client-errors')
    expect(request.method).toBe('POST')
    expect(request.keepalive).toBe(true)
    expect(request.headers.get('X-Request-ID')).toBe(reference)
    // A public route: no CSRF header is sent.
    expect(request.headers.get('X-CSRF-Token')).toBeNull()
    expect(await reports()).toEqual([{ kind: 'render', message: 'boom', path: '/', stack: error.stack, appVersion: '1.4.0' }])
  })

  it('sends the page path without its query or fragment', async () => {
    window.history.pushState({}, '', '/set-password?next=%2Fadmin#token=one-time-secret')
    reportClientError('error', new Error('link page failed'))

    const [report] = await reports()
    expect(report?.path).toBe('/set-password')
    const body = await (fetchMock.mock.calls[0]?.[0] as Request).clone().text()
    expect(body).not.toContain('one-time-secret')
    expect(body).not.toContain('next=')
  })

  it('cuts the message to 500 and the stack to 4,000 characters', async () => {
    const error = new Error('m'.repeat(900))
    error.stack = 's'.repeat(9000)
    reportClientError('error', error)
    const [report] = await reports()
    expect(report?.message).toHaveLength(500)
    expect(report?.stack).toHaveLength(4000)
  })

  it('reports an identical error once and gives it the same reference', () => {
    const error = new Error('same')
    const first = reportClientError('error', error)
    const second = reportClientError('error', error)
    expect(second).toBe(first)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    // The same message from a different source is a different report.
    reportClientError('unhandledrejection', error)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it(`sends at most ${MAX_REPORTS_PER_PAGE} reports per page load`, () => {
    const references = Array.from({ length: MAX_REPORTS_PER_PAGE + 3 }, (_, index) => reportClientError('error', new Error(`error ${index}`)))
    expect(fetchMock).toHaveBeenCalledTimes(MAX_REPORTS_PER_PAGE)
    expect(references.slice(0, MAX_REPORTS_PER_PAGE).every(Boolean)).toBe(true)
    expect(references.slice(MAX_REPORTS_PER_PAGE)).toEqual([undefined, undefined, undefined])
  })

  it('never reports an error raised by the reporting call itself', async () => {
    uninstall = installErrorReporting()
    // The report's own request fails while sending and raises an error on the page.
    fetchMock.mockImplementation(async () => {
      window.dispatchEvent(new ErrorEvent('error', { error: new Error('reporter broke'), message: 'reporter broke' }))
      throw new TypeError('Failed to fetch')
    })
    expect(() => reportClientError('error', new Error('original'))).not.toThrow()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect((await reports()).map((report) => report.message)).toEqual(['original'])
  })

  it('survives a fetch that throws synchronously', () => {
    fetchMock.mockImplementation(() => {
      throw new Error('blocked by policy')
    })
    expect(reportClientError('error', new Error('still fine'))).toMatch(/^web-/)
  })

  it('listens for uncaught errors and unhandled rejections, ignoring browser noise', async () => {
    uninstall = installErrorReporting()
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('uncaught'), message: 'uncaught' }))
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: new Error('rejected') }))
    window.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop completed with undelivered notifications.' }))
    window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' }))

    expect((await reports()).map(({ kind, message }) => [kind, message])).toEqual([
      ['error', 'uncaught'],
      ['unhandledrejection', 'rejected'],
    ])

    uninstall()
    window.dispatchEvent(new ErrorEvent('error', { message: 'after uninstall' }))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
