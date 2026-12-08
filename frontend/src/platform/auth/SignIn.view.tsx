import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'

import { Loading } from '@/platform/pages/pages.view'
import { Button, Card, Field, Input, ThemeToggle } from '@/platform/ui'

import { useAuth } from './auth.hook'
import { errorMessage } from './form'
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
    <main className="relative flex min-h-screen items-center justify-center bg-canvas px-4 text-fg">
      <div className="absolute top-3 right-3">
        <ThemeToggle />
      </div>
      <Card className="w-full max-w-sm p-6">
        <form onSubmit={submit} className="space-y-4">
          <h1 className="text-xl font-semibold">Sign in to {appName}</h1>
          <FormError message={error} />
          <Field label="Username" id="username">
            <Input name="username" autoComplete="username" required />
          </Field>
          <Field label="Password" id="password">
            <Input name="password" type="password" autoComplete="current-password" required />
          </Field>
          <Button type="submit" fullWidth loading={pending}>
            {pending ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </Card>
    </main>
  )
}
