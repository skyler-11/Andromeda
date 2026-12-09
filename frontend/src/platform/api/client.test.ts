import { afterEach, describe, expect, it, vi } from 'vitest'

import { envelope, errorResponse, metaEnvelope, stubApi, testUser } from '@/test/api'

import { api, ApiError, configureCsrf, expectOk, onSessionEnded, unwrap } from './client'

afterEach(() => {
  configureCsrf(undefined)
  document.cookie = 'test_csrf=; max-age=0'
})

describe('unwrap', () => {
  it('returns the envelope data on success', async () => {
    stubApi({ '/api/v1/meta': { body: metaEnvelope(['demo']) } })

    const meta = await unwrap(api.GET('/api/v1/meta'))

    expect(meta.modules).toEqual(['demo'])
  })

  it('throws ApiError carrying status and machine error code', async () => {
    stubApi({
      '/api/v1/health/ready': {
        status: 503,
        body: {
          status: 'error',
          code: 503,
          message: 'Service is not ready',
          error: { type: 'AppError', title: 'Service Unavailable', errorCode: 'NOT_READY' },
          requestId: 'abc',
        },
      },
    })

    const error = await unwrap(api.GET('/api/v1/health/ready')).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 503, errorCode: 'NOT_READY', message: 'Service is not ready', requestId: 'abc' })
  })

  it('takes the request ID from X-Request-ID when the failure has no envelope', async () => {
    stubApi({ '/api/v1/meta': { status: 502, body: 'Bad gateway', headers: { 'X-Request-ID': 'gw-123' } } })

    const error = await unwrap(api.GET('/api/v1/meta')).catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 502, requestId: 'gw-123' })
  })

  it('throws ApiError without envelope for non-JSON-envelope failures', async () => {
    stubApi({ '/api/v1/meta': { status: 502, body: 'Bad gateway' } })

    const error = await unwrap(api.GET('/api/v1/meta')).catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 502, envelope: undefined })
  })
})

describe('session transport', () => {
  const csrfConfig = { csrfCookie: 'test_csrf', csrfHeader: 'X-CSRF-Token' }

  it('sends the CSRF cookie value as a header on unsafe methods only', async () => {
    configureCsrf(csrfConfig)
    document.cookie = 'test_csrf=token%2B1'
    const fetchMock = stubApi({
      '/api/v1/auth/logout': envelope(null),
      '/api/v1/auth/me': envelope(testUser()),
    })

    await expectOk(api.POST('/api/v1/auth/logout'))
    await unwrap(api.GET('/api/v1/auth/me'))

    const [post, get] = fetchMock.mock.calls.map(([request]) => request)
    expect(post?.headers.get('X-CSRF-Token')).toBe('token+1')
    expect(get?.headers.has('X-CSRF-Token')).toBe(false)
  })

  it('refreshes once for concurrent expired requests and retries each', async () => {
    let refreshed = false
    const fetchMock = stubApi({
      '/api/v1/auth/me': () => (refreshed ? envelope(testUser()) : errorResponse(401, 'ACCESS_TOKEN_EXPIRED')),
      '/api/v1/auth/refresh': () => {
        refreshed = true
        return envelope(testUser())
      },
    })

    const users = await Promise.all([unwrap(api.GET('/api/v1/auth/me')), unwrap(api.GET('/api/v1/auth/me'))])

    expect(users.map((user) => user.username)).toEqual(['alice', 'alice'])
    const refreshCalls = fetchMock.mock.calls.filter(([request]) => request.url.endsWith('/auth/refresh'))
    expect(refreshCalls).toHaveLength(1)
  })

  it('ends the session when refresh fails', async () => {
    const ended = vi.fn()
    const unsubscribe = onSessionEnded(ended)
    stubApi({
      '/api/v1/auth/me': errorResponse(401, 'ACCESS_TOKEN_EXPIRED'),
      '/api/v1/auth/refresh': errorResponse(401, 'SESSION_EXPIRED'),
    })

    const error = await unwrap(api.GET('/api/v1/auth/me')).catch((e: unknown) => e)
    unsubscribe()

    expect(error).toMatchObject({ status: 401, errorCode: 'ACCESS_TOKEN_EXPIRED' })
    expect(ended).toHaveBeenCalledOnce()
  })

  it('does not treat a failed sign-in as a lost session', async () => {
    const ended = vi.fn()
    const unsubscribe = onSessionEnded(ended)
    const fetchMock = stubApi({ '/api/v1/auth/login': errorResponse(401, 'INVALID_CREDENTIALS') })

    await unwrap(api.POST('/api/v1/auth/login', { body: { username: 'a', password: 'b' } })).catch(() => undefined)
    unsubscribe()

    expect(ended).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
