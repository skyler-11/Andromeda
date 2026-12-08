import { KeyIcon } from '@heroicons/react/24/outline'
import { useState, type FormEvent } from 'react'

import { Alert, Button, Card, Field, Input, PageHeader } from '@/platform/ui'

import { useAuth } from './auth.hook'
import { AuthLayout } from './AuthLayout.view'
import { errorMessage } from './form'
import { FormError } from './form.view'

const FIELDS = [
  { name: 'currentPassword', label: 'Current password', autoComplete: 'current-password' },
  { name: 'newPassword', label: 'New password', autoComplete: 'new-password' },
  { name: 'confirmPassword', label: 'Repeat new password', autoComplete: 'new-password' },
] as const

/** `forced` renders the standalone page shown while the server requires a password change. */
export function ChangePasswordPage({ forced = false, appName }: { forced?: boolean; appName?: string }) {
  const { changePassword, signOut } = useAuth()
  const [error, setError] = useState<string>()
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setError(undefined)
    setDone(false)
    if (form.get('newPassword') !== form.get('confirmPassword')) {
      setError('The new passwords do not match.')
      return
    }
    setPending(true)
    try {
      await changePassword(String(form.get('currentPassword')), String(form.get('newPassword')))
      formElement.reset()
      setDone(true)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  const form = (
    <form onSubmit={submit} className="w-full max-w-sm space-y-4">
      <FormError message={error} />
      {done && (
        <Alert tone="success" role="status">
          Password changed. Other devices have been signed out.
        </Alert>
      )}
      {FIELDS.map((field) => (
        <Field key={field.name} label={field.label} id={field.name}>
          <Input name={field.name} type="password" autoComplete={field.autoComplete} required />
        </Field>
      ))}
      <Button type="submit" fullWidth loading={pending}>
        {pending ? 'Saving…' : 'Change password'}
      </Button>
      {forced && (
        <Button variant="ghost" fullWidth onClick={() => void signOut()}>
          Sign out
        </Button>
      )}
    </form>
  )

  if (!forced) {
    return (
      <div className="space-y-6">
        <PageHeader title="Change password" description="Other devices are signed out when you change it." icon={KeyIcon} />
        <Card className="max-w-lg p-6 sm:p-8">{form}</Card>
      </div>
    )
  }
  return (
    <AuthLayout appName={appName}>
      <div className="space-y-5">
        <PageHeader title="Change password" description="You must choose a new password before continuing." />
        {form}
      </div>
    </AuthLayout>
  )
}
