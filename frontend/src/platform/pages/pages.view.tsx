import { ArrowPathIcon } from '@heroicons/react/20/solid'

import { ApiError, isOutage } from '@/platform/api/client'
import { AuthLayout } from '@/platform/auth/AuthLayout.view'
import { ServiceUnavailablePage } from '@/platform/errors/ErrorPage.view'
import { ErrorScene } from '@/platform/errors/ErrorScene.view'
import { Button, ErrorReference, Spinner } from '@/platform/ui'

import { PAGES_TEXT } from './pages.messages'

export function Loading() {
  return (
    <p role="status" className="flex items-center gap-3 p-8 text-fg-muted">
      <Spinner label={null} />
      {PAGES_TEXT.loading}
    </p>
  )
}

/**
 * The app could not load its settings or the session. An outage (server or database unreachable)
 * shows the 503 page, which reloads by itself once the server is ready; any other failure shows
 * the reason and a reload button.
 */
export function StartupError({ error, onBack = () => window.location.reload() }: { error: unknown; onBack?: () => void }) {
  const message = error instanceof Error ? error.message : String(error)
  const reference = error instanceof ApiError ? error.requestId : undefined
  if (isOutage(error)) return <ServiceUnavailablePage standalone reference={reference} onBack={onBack} onRetry={onBack} />
  return (
    <AuthLayout>
      <div role="alert" className="flex flex-col items-center gap-3 text-center">
        <ErrorScene kind="broken" />
        <h1 className="text-title text-fg">{PAGES_TEXT.startupFailed}</h1>
        <p className="text-fg-muted">{message}</p>
        {reference && <ErrorReference value={reference} />}
        <Button icon={ArrowPathIcon} variant="outline" className="mt-3" onClick={() => window.location.reload()}>
          {PAGES_TEXT.reload}
        </Button>
      </div>
    </AuthLayout>
  )
}
