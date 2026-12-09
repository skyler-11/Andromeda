import { lazy, Suspense } from 'react'

import { RequireRole } from '@/platform/auth/AuthProvider.view'
import { Loading } from '@/platform/pages/pages.view'
import { Skeleton } from '@/platform/ui'

// Loaded on first visit, so an enabled-but-unused module costs no startup download.
const AuditLogPage = lazy(() => import('./AuditLog.view').then((module) => ({ default: module.AuditLogPage })))
// Only super administrators open System health → Retention; the panel loads when they do.
const AuditRetention = lazy(() => import('./AuditRetention.view'))

/** System health → Retention panel for the audit trail; the page around it is SUPER_ADMIN only. */
export function AuditRetentionPanel() {
  return (
    <Suspense fallback={<Skeleton lines={4} />}>
      <AuditRetention />
    </Suspense>
  )
}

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