import { useState, type ReactNode } from 'react'

import { ErrorBoundary } from '@/platform/ui'

import { ServerErrorPage } from './ErrorPage.view'
import { reportClientError } from './reporting'

/** The 500 page for a crashed page: reports the crash once and shows its reference. */
function CrashedPage({ error, reset, standalone }: { error: Error; reset: () => void; standalone: boolean }) {
  // Reporting is idempotent per error (same reference for a repeat), so a second render in Strict
  // Mode sends nothing more; each crash mounts this page afresh.
  const [reference] = useState(() => reportClientError('render', error))
  return <ServerErrorPage onRetry={reset} reference={reference} standalone={standalone} />
}

type PageErrorBoundaryProps = {
  children: ReactNode
  /** When it changes (the path), a shown error is cleared. */
  resetKey?: unknown
  /** For pages outside the app shell (sign-in, set password): the error page gets the sign-in frame. */
  standalone?: boolean
}

/** Shows the 500 page in place of a crashed page; navigating elsewhere (new `resetKey`) clears it. */
export function PageErrorBoundary({ children, resetKey, standalone = false }: PageErrorBoundaryProps) {
  return (
    <ErrorBoundary resetKey={resetKey} fallback={({ error, reset }) => <CrashedPage error={error} reset={reset} standalone={standalone} />}>
      {children}
    </ErrorBoundary>
  )
}
