import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'

import { Loading } from '@/platform/pages/pages.view'

import { useAuth } from './auth.hook'
import { errorMessage, inputClass, labelClass, primaryButtonClass } from './form'
import { FormError } from './form.view'

function redirectTarget(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/'
}

export function SignInPage({ appName }: { appName: string }) {
  const { state, signIn } = useAuth()
  const location = useLocation()
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)

  if (state.status === 'loading') return <Loading />
  if (state.status === 'signedIn') return <Navigate to={redirectTarget(location.state)} replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError(undefined)
    try {
      await signIn(String(form.get('username')), String(form.get('password')))
    } catch (caught) {
      setError(errorMessage(caught))
      setPending(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-900">
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h1 className="text-xl font-semibold">Sign in to {appName}</h1>
        <FormError message={error} />
        <div className="space-y-1">
          <label htmlFor="username" className={labelClass}>
            Username
          </label>
          <input id="username" name="username" autoComplete="username" required className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="password" className={labelClass}>
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className={inputClass}
          />
        </div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
