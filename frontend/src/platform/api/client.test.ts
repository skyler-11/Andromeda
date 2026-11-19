import { describe, expect, it } from 'vitest'

import { metaEnvelope, stubApi } from '@/test/api'

import { api, ApiError, unwrap } from './client'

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
    expect(error).toMatchObject({ status: 503, errorCode: 'NOT_READY', message: 'Service is not ready' })
  })

  it('throws ApiError without envelope for non-JSON-envelope failures', async () => {
    stubApi({ '/api/v1/meta': { status: 502, body: 'Bad gateway' } })

    const error = await unwrap(api.GET('/api/v1/meta')).catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 502, envelope: undefined })
  })
})
