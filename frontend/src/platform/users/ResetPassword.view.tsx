import { useEffect, useRef, useState, type FormEvent } from 'react'

import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { Button, Card, CardBody, Field, Input } from '@/platform/ui'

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
    <Card aria-labelledby="reset-heading">
      <CardBody>
        <h2 id="reset-heading" ref={titleRef} tabIndex={-1} className="text-lg font-semibold">
          Reset password for {user.username}
        </h2>
        <form onSubmit={submit} className="mt-4 max-w-md space-y-4">
          <p className="text-sm text-fg-muted">
            This signs out all of the user's sessions. They must change the temporary password at their next sign-in.
          </p>
          <FormError message={error} />
          <fieldset disabled={pending} className="space-y-4">
            <Field label="Temporary password" id="reset-temporary-password">
              <Input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                maxLength={1024}
                required
              />
            </Field>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={pending}>
                {pending ? 'Resetting…' : 'Reset password'}
              </Button>
              <Button variant="outline" onClick={onCancel}>
                Cancel
              </Button>
            </div>
          </fieldset>
        </form>
      </CardBody>
    </Card>
  )
}
