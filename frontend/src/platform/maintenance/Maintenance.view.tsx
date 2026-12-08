import { ExclamationTriangleIcon } from '@heroicons/react/20/solid'
import { ArrowPathIcon, WrenchScrewdriverIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'
import { Link } from 'react-router'

import { useAuth } from '@/platform/auth/auth.hook'
import { AuthLayout } from '@/platform/auth/AuthLayout.view'
import { Alert, Button, cn, IconTile, PAGE_GUTTERS } from '@/platform/ui'

import { useMaintenance } from './maintenance.hook'
import { MAINTENANCE_TEXT as TEXT } from './maintenance.messages'

/** Shown instead of the app to non-administrators while maintenance is on; returns by itself. */
export function MaintenancePage({ appName }: { appName: string }) {
  const { info, refresh } = useMaintenance()
  const { signOut } = useAuth()
  const [checking, setChecking] = useState(false)

  async function checkNow() {
    setChecking(true)
    await refresh()
    setChecking(false)
  }

  return (
    <AuthLayout appName={appName}>
      <div className="flex flex-col items-center gap-3 text-center">
        <IconTile icon={WrenchScrewdriverIcon} tint="warning" size="lg" />
        <h1 className="text-2xl font-bold tracking-tight">{TEXT.pageTitle}</h1>
        <p role="status" className="whitespace-pre-line text-fg">
          {info.message || TEXT.defaultMessage}
        </p>
        {info.since && <p className="text-sm text-fg-muted">{TEXT.since(new Date(info.since).toLocaleString())}</p>}
        <p className="text-sm text-fg-muted">{TEXT.autoCheck}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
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

/** Slim warning for administrators, who keep working during maintenance. */
export function MaintenanceBanner({ linkToSystem }: { linkToSystem: boolean }) {
  const { info } = useMaintenance()
  if (!info.enabled) return null
  return (
    <div role="status" className={cn('border-b border-warning-soft-border bg-warning-soft py-2 text-sm text-warning-soft-fg', PAGE_GUTTERS)}>
      <p className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1">
        <ExclamationTriangleIcon aria-hidden="true" className="size-4 shrink-0" />
        <span className="font-semibold">{TEXT.banner}</span>
        {linkToSystem && (
          <Link to="/admin/system" className="underline underline-offset-2">
            {TEXT.bannerLink}
          </Link>
        )}
      </p>
    </div>
  )
}

/** Notice on the sign-in page; the server refuses non-administrators until maintenance ends. */
export function MaintenanceSignInNotice({ showMessage = true }: { showMessage?: boolean }) {
  const { info } = useMaintenance()
  if (!info.enabled) return null
  return (
    <Alert tone="warning" title={TEXT.signInNotice}>
      {showMessage && info.message && <p className="whitespace-pre-line">{info.message}</p>}
    </Alert>
  )
}
