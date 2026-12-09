import { ArrowPathIcon } from '@heroicons/react/20/solid'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'

import { ApiError } from '@/platform/api/client'
import { AuthLayout } from '@/platform/auth/AuthLayout.view'
import { Button, ErrorReference, IconTile, Spinner } from '@/platform/ui'

import { PAGES_TEXT } from './pages.messages'

export function Loading() {
  return (
    <p role="status" className="flex items-center gap-3 p-8 text-fg-muted">
      <Spinner label={null} />
      {PAGES_TEXT.loading}
    </p>
  )
}

/** The app could not load its settings or the session: the sign-in frame with the reason and a retry. */
export function StartupError({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : String(error)
  const reference = error instanceof ApiError ? error.requestId : undefined
  return (
    <AuthLayout>
      <div role="alert" className="flex flex-col items-center gap-3 text-center">
        <IconTile icon={ExclamationTriangleIcon} tint="danger" size="lg" />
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
