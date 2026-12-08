import type { ReactNode } from 'react'

import { ErrorBoundary } from '@/platform/ui'

import { ServerErrorPage } from './ErrorPage.view'

/** Shows the 500 page in place of a crashed page; navigating elsewhere (new `resetKey`) clears it. */
export function PageErrorBoundary({ children, resetKey }: { children: ReactNode; resetKey?: unknown }) {
  return (
    <ErrorBoundary resetKey={resetKey} fallback={({ reset }) => <ServerErrorPage onRetry={reset} />}>
      {children}
    </ErrorBoundary>
  )
}
