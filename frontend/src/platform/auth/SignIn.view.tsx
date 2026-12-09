import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'

import { MAINTENANCE_CODE } from '@/platform/maintenance/maintenance.messages'
import { MaintenanceSignInNotice } from '@/platform/maintenance/Maintenance.view'
import { Loading } from '@/platform/pages/pages.view'
import { Button, Field, Input } from '@/platform/ui'

import { useAuth } from './auth.hook'
import { AuthLayout } from './AuthLayout.view'
import { errorCode, errorMessage } from './form'
import { FormError } from './form.view'
import { safeReturnTo } from './returnTo'

/** The remembered page, unless it belonged to a different user's ended session. */
function redirectTarget(state: unknown, userId: number): string {
  const remembered = state as { from?: unknown; userId?: unknown } | null
  if (typeof remembered?.userId === 'number' && remembered.userId !== userId) return '/'
  return safeReturnTo(remembered?.from)
}

export function SignInPage({ appName }: { appName: string }) {
  const { state, signIn } = useAuth()
  const location = useLocation()
  const [error, setError] = useState<string>()
  // The server's maintenance message is shown once, as the error, rather than also in the notice.
  const [refusedForMaintenance, setRefusedForMaintenance] = useState(false)
  const [pending, setPending] = useState(false)

  if (state.status === 'loading') return <Loading />
  if (state.status === 'signedIn') return <Navigate to={redirectTarget(location.state, state.user.id)} replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError(undefined)
    try {
      await signIn(String(form.get('username')), String(form.get('password')))
    } catch (caught) {
      setError(errorMessage(caught))
      setRefusedForMaintenance(errorCode(caught) === MAINTENANCE_CODE)
      setPending(false)
    }
  }

  return (
    <AuthLayout appName={appName}>
      <form onSubmit={submit} className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Sign in to {appName}</h1>
          <p className="text-sm text-fg-muted">Use the account your administrator gave you.</p>
        </div>
        <MaintenanceSignInNotice showMessage={!refusedForMaintenance} />
        <FormError message={error} />
        <Field label="Username" id="username">
          <Input name="username" autoComplete="username" required />
        </Field>
        <Field label="Password" id="password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <Button type="submit" size="lg" fullWidth loading={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  )
}
