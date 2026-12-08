import { lazy, Suspense } from 'react'

import { RequireRole } from '@/platform/auth/AuthProvider.view'
import { Loading } from '@/platform/pages/pages.view'

// Loaded on first visit, so an enabled-but-unused module costs no startup download.
const AuditLogPage = lazy(() => import('./AuditLog.view').then((module) => ({ default: module.AuditLogPage })))

/** Route element: administrators only (navigation aid; the API enforces access). */
export function AuditLogRoute() {
  return (
    <RequireRole minRole="ADMIN">
      <Suspense fallback={<Loading />}>
        <AuditLogPage />
      </Suspense>
    </RequireRole>
  )
}