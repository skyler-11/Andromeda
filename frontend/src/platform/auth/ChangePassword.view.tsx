import { useState, type FormEvent } from 'react'

import { useAuth } from './auth.hook'
import { errorMessage, inputClass, labelClass, primaryButtonClass } from './form'
import { FormError } from './form.view'

const FIELDS = [
  { name: 'currentPassword', label: 'Current password', autoComplete: 'current-password' },
  { name: 'newPassword', label: 'New password', autoComplete: 'new-password' },
  { name: 'confirmPassword', label: 'Repeat new password', autoComplete: 'new-password' },
] as const

/** `forced` renders the standalone page shown while the server requires a password change. */
export function ChangePasswordPage({ forced = false }: { forced?: boolean }) {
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

  const content = (
    <form onSubmit={submit} className="w-full max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">Change password</h1>
      {forced && <p className="text-sm text-slate-600">You must choose a new password before continuing.</p>}
      <FormError message={error} />
      {done && (
        <p role="status" className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          Password changed. Other devices have been signed out.
        </p>
      )}
      {FIELDS.map((field) => (
        <div key={field.name} className="space-y-1">
          <label htmlFor={field.name} className={labelClass}>
            {field.label}
          </label>
          <input
            id={field.name}
            name={field.name}
            type="password"
            autoComplete={field.autoComplete}
            required
            className={inputClass}
          />
        </div>
      ))}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? 'Saving…' : 'Change password'}
      </button>
      {forced && (
        <button type="button" onClick={() => void signOut()} className="w-full text-sm text-slate-600 underline">
          Sign out
        </button>
      )}
    </form>
  )

  if (!forced) return content
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-900">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">{content}</div>
    </main>
  )
}
