import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'

import type { CurrentUser } from '@/platform/auth/auth.api'
import { AuthContext, type Auth } from '@/platform/auth/auth.hook'
import { UiProvider } from '@/platform/ui'

import { testUser } from './api'

/**
 * Render one page as a signed-in user, with the design-system providers and a router, but
 * without the app shell or `/meta`. For module and feature page tests. `at` is the starting
 * address (with any query); pages with their own paths can be wrapped in `<Routes>`.
 */
export function renderPage(page: ReactNode, user: Record<string, unknown> = {}, { at = '/' }: { at?: string } = {}) {
  const auth: Auth = {
    state: { status: 'signedIn', user: testUser({ role: 'ADMIN', ...user }) as CurrentUser },
    signIn: vi.fn(),
    signOut: vi.fn(),
    changePassword: vi.fn(),
    refreshUser: vi.fn(async () => undefined),
    replaceUser: vi.fn(),
  }
  const router = createMemoryRouter([{ path: '*', element: page }], { initialEntries: [at] })
  render(
    <UiProvider>
      <AuthContext value={auth}>
        <QueryClientProvider client={createTestQueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AuthContext>
    </UiProvider>,
  )
  return auth
}

/** A fresh cache per test that never retries, so failures show at once. */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}

/** Query parameters of every request the stubbed fetch received for `path`. */
export function queriesFor(fetchMock: { mock: { calls: [Request][] } }, path: string): URLSearchParams[] {
  return fetchMock.mock.calls
    .map(([request]) => new URL(request.url))
    .filter((url) => url.pathname === path)
    .map((url) => url.searchParams)
}
