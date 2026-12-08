import { useEffect, useRef, useState, type FormEvent } from 'react'

import { errorMessage, inputClass, labelClass } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'

import type { ManagedUser } from './users.api'

type Props = {
  user: ManagedUser
  resetPassword: (userId: number, password: string) => Promise<ManagedUser>
  onCancel: () => void
  onSaved: (message: string) => void
}

export function ResetPassword({ user, resetPassword, onCancel, onSaved }: Props) {
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(undefined)
    setPending(true)
    try {
      const saved = await resetPassword(user.id, password)
      onSaved(`Password reset for ${saved.username}.`)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <section aria-labelledby="reset-heading" className="rounded-md border border-slate-200 bg-white p-5">
      <h2 id="reset-heading" ref={titleRef} tabIndex={-1} className="text-lg font-semibold">
        Reset password for {user.username}
      </h2>
      <form onSubmit={submit} className="mt-4 max-w-md space-y-4">
        <p className="text-sm text-slate-600">
          This signs out all of the user's sessions. They must change the temporary password at their next sign-in.
        </p>
        <FormError message={error} />
        <fieldset disabled={pending} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="reset-temporary-password" className={labelClass}>Temporary password</label>
            <input
              id="reset-temporary-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              maxLength={1024}
              required
              className={inputClass}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60">
              {pending ? 'Resetting…' : 'Reset password'}
            </button>
            <button type="button" onClick={onCancel} className="rounded-md border border-slate-300 px-4 py-2 text-sm disabled:opacity-60">
              Cancel
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  )
}
