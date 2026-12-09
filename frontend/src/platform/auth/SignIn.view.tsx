import { ArrowLeftIcon, LockClosedIcon, UserIcon } from '@heroicons/react/20/solid'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'

import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { ApiError } from '@/platform/api/client'
import { MAINTENANCE_CODE } from '@/platform/maintenance/maintenance.messages'
import { MaintenanceSignInNotice } from '@/platform/maintenance/Maintenance.view'
import { Loading } from '@/platform/pages/pages.view'
import { Alert, Button, cn, Field, Input } from '@/platform/ui'

import { useAuth } from './auth.hook'
import { SIGN_IN_ERROR_CODES, SIGN_IN_TEXT as TEXT } from './auth.messages'
import { AuthHeading, AuthLayout, type AuthTile } from './AuthLayout.view'
import { errorCode, failureOf, type Failure } from './form'
import { FormError } from './form.view'
import { safeReturnTo } from './returnTo'

/** The remembered page, unless it belonged to a different user's ended session. */
function redirectTarget(state: unknown, userId: number): string {
  const remembered = state as { from?: unknown; userId?: unknown } | null
  if (typeof remembered?.userId === 'number' && remembered.userId !== userId) return '/'
  return safeReturnTo(remembered?.from)
}

const TICK_MS = 250

/** Whole seconds left of a wait started with `start(seconds)`; 0 when not waiting. */
function useCountdown(): [number, (seconds: number) => void] {
  const [until, setUntil] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const start = useCallback((seconds: number) => {
    const startedAt = Date.now()
    setNow(startedAt)
    setUntil(startedAt + seconds * 1000)
  }, [])
  useEffect(() => {
    if (until === null) return
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= until) setUntil(null)
    }, TICK_MS)
    return () => window.clearInterval(timer)
  }, [until])
  return [until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000)), start]
}

type SignInPageProps = {
  appName: string
  /** The app's bento tiles (src/app/brand.ts), shown under the card on wide screens. */
  tiles?: readonly AuthTile[]
  /** The app's public landing page, if it has one: a small link back to it under the form. */
  aboutPath?: string
}

export function SignInPage({ appName, tiles, aboutPath }: SignInPageProps) {
  useDocumentTitle(TEXT.pageTitle)
  const { state, signIn } = useAuth()
  const location = useLocation()
  const [failure, setFailure] = useState<Failure>()
  // The server's maintenance message is shown once, as the error, rather than also in the notice.
  const [refusedForMaintenance, setRefusedForMaintenance] = useState(false)
  const [pending, setPending] = useState(false)
  const [shaking, setShaking] = useState(false)
  const [waitSeconds, startWait] = useCountdown()
  const passwordRef = useRef<HTMLInputElement>(null)

  if (state.status === 'loading') return <Loading />
  if (state.status === 'signedIn') return <Navigate to={redirectTarget(location.state, state.user.id)} replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (waitSeconds > 0) return
    const form = new FormData(event.currentTarget)
    setPending(true)
    setFailure(undefined)
    try {
      await signIn(String(form.get('username')), String(form.get('password')))
    } catch (caught) {
      const code = errorCode(caught)
      setFailure(failureOf(caught))
      setRefusedForMaintenance(code === MAINTENANCE_CODE)
      if (caught instanceof ApiError && caught.status === 429 && caught.retryAfterSeconds) startWait(caught.retryAfterSeconds)
      if (code === SIGN_IN_ERROR_CODES.invalid) {
        // A gentle shake (none under reduced motion), and the password ready to retype.
        setShaking(true)
        passwordRef.current?.focus()
        passwordRef.current?.select()
      }
      setPending(false)
    }
  }

  const waiting = waitSeconds > 0
  const reason = state.status === 'signedOut' ? state.reason : 'none'
  const notice = reason === 'ended' ? TEXT.ended : reason === 'other-tab' ? TEXT.otherTab : null
  return (
    <AuthLayout appName={appName} tiles={tiles}>
      <AuthHeading title={TEXT.title} subtitle={TEXT.subtitle(appName)} help={TEXT.help} />
      <form
        onSubmit={submit}
        data-shake={shaking || undefined}
        onAnimationEnd={() => setShaking(false)}
        className={cn('space-y-5', shaking && 'motion-safe:animate-shake')}
      >
        {notice && !failure && (
          <Alert tone="info" role="status">
            {notice}
          </Alert>
        )}
        <MaintenanceSignInNotice showMessage={!refusedForMaintenance} />
        <FormError failure={failure} />
        <Field label={TEXT.username} id="username">
          <Input name="username" icon={UserIcon} autoComplete="username" required className="min-h-10" />
        </Field>
        <Field label={TEXT.password} id="password">
          <Input ref={passwordRef} name="password" type="password" icon={LockClosedIcon} autoComplete="current-password" required className="min-h-10" />
        </Field>
        <Button type="submit" size="lg" fullWidth loading={pending} disabled={waiting} className="mt-2">
          {pending ? TEXT.submitting : waiting ? TEXT.waiting(waitSeconds) : TEXT.submit}
        </Button>
      </form>
      {aboutPath && (
        <p className="mt-6 text-center text-sm">
          <Link to={aboutPath} className="inline-flex items-center gap-1 rounded-sm font-medium text-accent underline-offset-2 hover:underline">
            <ArrowLeftIcon aria-hidden="true" className="size-4" />
            {TEXT.about(appName)}
          </Link>
        </p>
      )}
    </AuthLayout>
  )
}
