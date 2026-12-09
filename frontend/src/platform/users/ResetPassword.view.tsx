import { useEffect, useRef, useState, type FormEvent } from 'react'

import { failureOf, type Failure } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { Button, Field, Input, Modal, useToast } from '@/platform/ui'

import { PasswordDeliveryChoice } from './PasswordDeliveryChoice.view'
import type { ManagedUser, ResetPasswordRequest, SavedUser } from './users.api'
import { focusFirstInvalid, passwordFieldErrors, type PasswordFieldErrors } from './users.errors'
import { USERS_TEXT, type PasswordDelivery } from './users.messages'

const TEXT = USERS_TEXT.reset

type Props = {
  open: boolean
  user: ManagedUser
  /** From `/meta`: whether emailed links can be sent. Without them only a temporary password is offered. */
  passwordLinks: boolean
  resetPassword: (userId: number, body: ResetPasswordRequest) => Promise<SavedUser>
  onClose: () => void
  /** Without a message the dialog closes quietly (the outcome was already shown as a toast). */
  onSaved: (message?: string) => void
}

/** Reset an account's password in a centered dialog: an emailed link or a temporary password. */
export function ResetPasswordDialog({ open, user, passwordLinks, resetPassword, onClose, onSaved }: Props) {
  const toast = useToast()
  const [delivery, setDelivery] = useState<PasswordDelivery>(passwordLinks ? 'link' : 'password')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<Failure>()
  const [fieldErrors, setFieldErrors] = useState<PasswordFieldErrors>({})
  const formRef = useRef<HTMLFormElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const byLink = delivery === 'link'

  useEffect(() => {
    if (Object.keys(fieldErrors).length > 0) focusFirstInvalid(formRef.current)
  }, [fieldErrors])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFailure(undefined)
    setFieldErrors({})
    setPending(true)
    try {
      const body: ResetPasswordRequest = byLink ? { sendLink: true } : { sendLink: false, temporaryPassword: password }
      const result = await resetPassword(user.id, body)
      if (byLink) {
        toast.success(result.message)
        onSaved()
      } else {
        onSaved(USERS_TEXT.passwordReset(result.user.username))
      }
    } catch (caught) {
      const inline = passwordFieldErrors(caught)
      // There is no email field here: a missing address is a problem with the link choice.
      if (inline) setFieldErrors(inline.email ? { delivery: inline.email } : inline)
      else setFailure(failureOf(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={pending}
      title={TEXT.title(user.username)}
      description={byLink ? USERS_TEXT.resetIntroLink : USERS_TEXT.resetIntroPassword}
      // With links the choice comes first; otherwise straight to the password.
      initialFocus={passwordLinks ? undefined : passwordRef}
      onSubmit={submit}
      formRef={formRef}
      noValidate={byLink}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {USERS_TEXT.form.cancel}
          </Button>
          <Button type="submit" loading={pending}>
            {pending ? (byLink ? USERS_TEXT.sendingLink : TEXT.submitting) : byLink ? USERS_TEXT.sendLink : TEXT.submit}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormError failure={failure} />
        <fieldset disabled={pending} className="space-y-4">
          {passwordLinks && <PasswordDeliveryChoice purpose="reset" value={delivery} onChange={setDelivery} error={fieldErrors.delivery} />}
          {!byLink && (
            <Field label={USERS_TEXT.form.temporaryPassword} id="reset-temporary-password" error={fieldErrors.password}>
              <Input
                ref={passwordRef}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                maxLength={1024}
                required
              />
            </Field>
          )}
        </fieldset>
      </div>
    </Modal>
  )
}
