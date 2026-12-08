import { useEffect, useRef, useState, type FormEvent } from 'react'

import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { Button, Card, CardBody, Field, Input, useToast } from '@/platform/ui'

import { PasswordDeliveryChoice } from './PasswordDeliveryChoice.view'
import type { ManagedUser, ResetPasswordRequest, SavedUser } from './users.api'
import { focusFirstInvalid, passwordFieldErrors, type PasswordFieldErrors } from './users.errors'
import { USERS_TEXT, type PasswordDelivery } from './users.messages'

type Props = {
  user: ManagedUser
  /** From `/meta`: whether emailed links can be sent. Without them only a temporary password is offered. */
  passwordLinks: boolean
  resetPassword: (userId: number, body: ResetPasswordRequest) => Promise<SavedUser>
  onCancel: () => void
  /** Without a message the panel closes quietly (the outcome was already shown as a toast). */
  onSaved: (message?: string) => void
}

export function ResetPassword({ user, passwordLinks, resetPassword, onCancel, onSaved }: Props) {
  const toast = useToast()
  const [delivery, setDelivery] = useState<PasswordDelivery>(passwordLinks ? 'link' : 'password')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const [fieldErrors, setFieldErrors] = useState<PasswordFieldErrors>({})
  const titleRef = useRef<HTMLHeadingElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const byLink = delivery === 'link'

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  useEffect(() => {
    if (Object.keys(fieldErrors).length > 0) focusFirstInvalid(formRef.current)
  }, [fieldErrors])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(undefined)
    setFieldErrors({})
    setPending(true)
    try {
      const body: ResetPasswordRequest = byLink ? { sendLink: true } : { sendLink: false, temporaryPassword: password }
      const result = await resetPassword(user.id, body)
      if (byLink) {
        toast.success(result.message)
        onSaved()
      } else {
        onSaved(`Password reset for ${result.user.username}.`)
      }
    } catch (caught) {
      const inline = passwordFieldErrors(caught)
      // There is no email field here: a missing address is a problem with the link choice.
      if (inline) setFieldErrors(inline.email ? { delivery: inline.email } : inline)
      else setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  const idle = byLink ? USERS_TEXT.sendLink : 'Reset password'
  const busy = byLink ? USERS_TEXT.sendingLink : 'Resetting…'
  return (
    <Card aria-labelledby="reset-heading">
      <CardBody>
        <h2 id="reset-heading" ref={titleRef} tabIndex={-1} className="text-lg font-semibold">
          Reset password for {user.username}
        </h2>
        <form ref={formRef} onSubmit={submit} className="mt-4 max-w-md space-y-4" noValidate={byLink}>
          <p className="text-sm text-fg-muted">{byLink ? USERS_TEXT.resetIntroLink : USERS_TEXT.resetIntroPassword}</p>
          <FormError message={error} />
          <fieldset disabled={pending} className="space-y-4">
            {passwordLinks && (
              <PasswordDeliveryChoice purpose="reset" value={delivery} onChange={setDelivery} error={fieldErrors.delivery} />
            )}
            {!byLink && (
              <Field label="Temporary password" id="reset-temporary-password" error={fieldErrors.password}>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  maxLength={1024}
                  required
                />
              </Field>
            )}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={pending}>
                {pending ? busy : idle}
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
