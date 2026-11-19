import { vi } from 'vitest'

/** Stub fetch so each path returns the given status and JSON body. */
export function stubApi(routes: Record<string, { status?: number; body: unknown }>) {
  const fetchMock = vi.fn(async (request: Request) => {
    const route = routes[new URL(request.url).pathname]
    if (!route) return new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } })
    return new Response(JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function metaEnvelope(modules: string[] = []) {
  return {
    status: 'success',
    code: 200,
    message: 'Application metadata',
    data: { name: 'Test App', shortName: 'test', version: '0.0.0', platformVersion: '0.0.0', modules },
  }
}
