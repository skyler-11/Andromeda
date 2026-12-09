import { vi } from 'vitest'

type StubResponse = { status?: number; body: unknown; headers?: Record<string, string> }
type StubRoute = StubResponse | ((request: Request) => StubResponse | Promise<StubResponse>)

/** Stub fetch so each path returns the given status and JSON body, or a per-request handler's. */
export function stubApi(routes: Record<string, StubRoute>) {
  const fetchMock = vi.fn(async (request: Request) => {
    const route = routes[new URL(request.url).pathname]
    if (!route) return new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } })
    const { status = 200, body, headers } = typeof route === 'function' ? await route(request) : route
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function envelope(data: unknown, message = 'OK') {
  return { body: { status: 'success', code: 200, message, data } }
}

export function errorResponse(status: number, errorCode: string, message = errorCode) {
  return {
    status,
    body: {
      status: 'error',
      code: status,
      message,
      error: { type: 'AppError', title: 'Error', errorCode },
      requestId: 'test',
    },
  }
}

type MetaOptions = {
  passwordLinks?: boolean
  maintenance?: { enabled: boolean; message: string | null; since: string | null }
}

export function metaEnvelope(
  modules: string[] = [],
  { passwordLinks = false, maintenance = { enabled: false, message: null, since: null } }: MetaOptions = {},
) {
  return {
    status: 'success',
    code: 200,
    message: 'Application metadata',
    data: {
      name: 'Test App',
      shortName: 'test',
      version: '0.0.0',
      platformVersion: '0.0.0',
      modules,
      passwordLinks,
      maintenance,
      auth: { csrfCookie: 'test_csrf', csrfHeader: 'X-CSRF-Token' },
    },
  }
}

export function testUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    username: 'alice',
    displayName: 'Alice Doe',
    email: null,
    role: 'USER',
    mustChangePassword: false,
    preferences: { theme: 'dark', accent: null, customAccent: null, layout: 'sidebar', density: 'comfortable' },
    // Far enough ahead that no test meets the session-expiry warning unless it sets its own.
    session: { idleExpiresAt: '2999-01-01T00:00:00Z', expiresAt: '2999-01-08T00:00:00Z' },
    ...overrides,
  }
}

/** The sign-in page's heading; the app's name is on the line below it. */
export const SIGN_IN_HEADING = 'Welcome back'

/** The home page's heading for testUser(): a greeting that depends on the time of day. */
export const HOME_HEADING = /^Good (morning|afternoon|evening), Alice Doe$/
