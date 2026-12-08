import { lazy, Suspense } from 'react'

import { RequireRole } from '@/platform/auth/AuthProvider.view'
import { Loading } from '@/platform/pages/pages.view'

// Loaded on first visit, so an enabled-but-unused module costs no startup download.
const EmailOutboxPage = lazy(() => import('./EmailOutbox.view').then((module) => ({ default: module.EmailOutboxPage })))

/** Route element: administrators only (navigation aid; the API enforces access). */
export function EmailOutboxRoute() {
  return (
    <RequireRole minRole="ADMIN">
      <Suspense fallback={<Loading />}>
        <EmailOutboxPage />
      </Suspense>
    </RequireRole>
  )
}