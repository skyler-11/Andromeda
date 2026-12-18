import { ExclamationTriangleIcon } from '@heroicons/react/20/solid'
import { ArrowPathIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'
import { Link } from 'react-router'

import { useAuth } from '@/platform/auth/auth.hook'
import { AuthLayout } from '@/platform/auth/AuthLayout.view'
import { ErrorScene } from '@/platform/errors/ErrorScene.view'
import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { Alert, Button, cn } from '@/platform/ui'

import { useMaintenance } from './maintenance.hook'
import { MAINTENANCE_TEXT as TEXT } from './maintenance.messages'

/** Shown instead of the app to non-administrators while maintenance is on; returns by itself. */
export function MaintenancePage({ appName }: { appName: string }) {
  useDocumentTitle(TEXT.pageTitle)
  const { info, refresh } = useMaintenance()
  const { signOut } = useAuth()
  const [checking, setChecking] = useState(false)

  async function checkNow() {
    setChecking(true)
    await refresh()
    setChecking(false)
  }

  return (
    <AuthLayout appName={appName} size="md">
      <div className="flex flex-col items-center gap-3 text-center">
        <ErrorScene kind="maintenance" />
        <h1 className="text-title text-fg">{TEXT.pageTitle}</h1>
        <p role="status" className="text-base whitespace-pre-line text-fg">
          {info.message || TEXT.defaultMessage}
        </p>
        {info.since && <p className="text-sm text-fg-muted">{TEXT.since(new Date(info.since).toLocaleString())}</p>}
        <p className="text-sm text-fg-muted">{TEXT.autoCheck}</p>
        <div className="mt-3 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
          <Button icon={ArrowPathIcon} loading={checking} onClick={() => void checkNow()}>
            {TEXT.checkNow}
          </Button>
          <Button variant="outline" onClick={() => void signOut()}>
            {TEXT.signOut}
          </Button>
        </div>
      </div>
    </AuthLayout>
  )
}

/** Slim notice for administrators, who keep working during maintenance. */
export function MaintenanceBanner({ linkToSystem, contentClassName }: { linkToSystem: boolean; contentClassName?: string }) {
  const { info } = useMaintenance()
  if (!info.enabled) return null
  return (
    <div role="status" className="border-b border-warning-line bg-warning-wash py-2 text-sm text-fg">
      <p className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', contentClassName)}>
        <ExclamationTriangleIcon aria-hidden="true" className="size-4 shrink-0 text-warning-soft-fg" />
        <span className="font-medium">{TEXT.banner}</span>
        {linkToSystem && (
          <Link to="/admin/system?tab=maintenance" className="font-medium text-accent underline underline-offset-2">
            {TEXT.bannerLink}
          </Link>
        )}
      </p>
    </div>
  )
}

/** Calm notice on the sign-in page; the server refuses non-administrators until maintenance ends. */
export function MaintenanceSignInNotice({ showMessage = true }: { showMessage?: boolean }) {
  const { info } = useMaintenance()
  if (!info.enabled) return null
  return (
    <Alert tone="warning" title={TEXT.signInNotice}>
      {showMessage && info.message && <p className="whitespace-pre-line">{info.message}</p>}
    </Alert>
  )
}
