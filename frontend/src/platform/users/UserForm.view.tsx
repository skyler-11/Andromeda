import { useEffect, useRef, useState, type FormEvent } from 'react'

import type { CurrentUser, Role } from '@/platform/auth/auth.api'
import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { Button, Card, CardBody, Checkbox, Field, Input, Select, useToast } from '@/platform/ui'

import { PasswordDeliveryChoice } from './PasswordDeliveryChoice.view'
import type { CreateUserRequest, ManagedUser, SavedUser, UpdateUserRequest } from './users.api'
import {
  controlCharacterErrors,
  focusFirstInvalid,
  passwordFieldErrors,
  type PasswordFieldErrors,
  type UserFieldErrors,
} from './users.errors'
import { USERS_TEXT, type PasswordDelivery } from './users.messages'

type Props = {
  actor: CurrentUser
  user?: ManagedUser
  /** From `/meta`: whether emailed links can be sent. Without them only a temporary password is offered. */
  passwordLinks: boolean
  create: (body: CreateUserRequest) => Promise<SavedUser>
  update: (userId: number, body: UpdateUserRequest) => Promise<SavedUser>
  onCancel: () => void
  onSaved: (message: string) => void
}

type CredentialsProps = {
  passwordLinks: boolean
  delivery: PasswordDelivery
  onDelivery: (value: PasswordDelivery) => void
  password: string
  onPassword: (value: string) => void
  errors: PasswordFieldErrors
}

/** How a new account gets its first password: an emailed link (when available) or a temporary one. */
function NewAccountCredentials({ passwordLinks, delivery, onDelivery, password, onPassword, errors }: CredentialsProps) {
  return (
    <>
      {passwordLinks && <PasswordDeliveryChoice purpose="create" value={delivery} onChange={onDelivery} error={errors.delivery} />}
      {delivery === 'password' && (
        <Field
          label="Temporary password"
          id="user-temporary-password"
          hint="The user must change this password at their next sign-in."
          error={errors.password}
        >
          <Input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => onPassword(event.target.value)}
            maxLength={1024}
            required
          />
        </Field>
      )}
    </>
  )
}

export function UserForm({ actor, user, passwordLinks, create, update, onCancel, onSaved }: Props) {
  const toast = useToast()
  const [username, setUsername] = useState(user?.username ?? '')
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [role, setRole] = useState<Role>(user?.role ?? 'USER')
  const [isActive, setIsActive] = useState(user?.isActive ?? true)
  const [delivery, setDelivery] = useState<PasswordDelivery>(passwordLinks ? 'link' : 'password')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const [fieldErrors, setFieldErrors] = useState<UserFieldErrors>({})
  const titleRef = useRef<HTMLHeadingElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const allowedRoles: Role[] = actor.role === 'SUPER_ADMIN' ? ['USER', 'ADMIN', 'SUPER_ADMIN'] : ['USER']
  const byLink = !user && delivery === 'link'

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  useEffect(() => {
    if (Object.keys(fieldErrors).length > 0) focusFirstInvalid(formRef.current)
  }, [fieldErrors])

  function newAccount(): CreateUserRequest {
    const base = { username: username.trim(), displayName: displayName.trim(), email: email.trim() || null, role }
    return byLink ? { ...base, sendSetupLink: true } : { ...base, sendSetupLink: false, temporaryPassword: password }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(undefined)
    setFieldErrors({})
    if (!user && !username.trim()) {
      setError('Enter a username.')
      return
    }
    if (!displayName.trim()) {
      setError('Enter a display name.')
      return
    }
    if (byLink && !email.trim()) {
      setFieldErrors({ email: USERS_TEXT.emailRequiredForLink })
      return
    }
    setPending(true)
    try {
      if (user) {
        const { user: saved } = await update(user.id, { displayName: displayName.trim(), email: email.trim() || null, role, isActive })
        onSaved(`Updated ${saved.username}.`)
        return
      }
      const result = await create(newAccount())
      if (byLink) toast.success(result.message)
      onSaved(`Created ${result.user.username}.`)
    } catch (caught) {
      const inline = controlCharacterErrors(caught) ?? (user ? undefined : passwordFieldErrors(caught))
      if (inline) setFieldErrors(inline)
      else setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card aria-labelledby="user-form-heading">
      <CardBody>
        <h2 id="user-form-heading" ref={titleRef} tabIndex={-1} className="text-lg font-semibold">
          {user ? `Edit ${user.username}` : 'Add user'}
        </h2>
        <form ref={formRef} onSubmit={submit} className="mt-4 max-w-md space-y-4">
          <FormError message={error} />
          <fieldset disabled={pending} className="space-y-4">
            {!user && (
              <Field label="Username" id="user-username" error={fieldErrors.username}>
                <Input value={username} onChange={(event) => setUsername(event.target.value)} maxLength={150} required />
              </Field>
            )}
            <Field label="Display name" id="user-display-name" error={fieldErrors.displayName}>
              <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={200} required />
            </Field>
            <Field label={byLink ? 'Email' : 'Email (optional)'} id="user-email" required={byLink} error={fieldErrors.email}>
              <Input
                type="text"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={320}
              />
            </Field>
            {actor.role === 'SUPER_ADMIN' && (
              <Field label="Role" id="user-role">
                <Select
                  value={role}
                  options={allowedRoles.map((option) => ({ value: option, label: option }))}
                  onChange={(event) => {
                    const selected = allowedRoles.find((candidate) => candidate === event.target.value)
                    if (selected) setRole(selected)
                    else setError('Select a valid role.')
                  }}
                />
              </Field>
            )}
            {user ? (
              <div className="space-y-1">
                <Checkbox
                  label="Account active"
                  description="Deactivating an account signs out all of its sessions."
                  checked={isActive}
                  onChange={(event) => setIsActive(event.target.checked)}
                />
                {user.id === actor.id && (
                  <p className="text-sm text-fg-muted">Changes to your role or status take effect immediately.</p>
                )}
              </div>
            ) : (
              <NewAccountCredentials
                passwordLinks={passwordLinks}
                delivery={delivery}
                onDelivery={setDelivery}
                password={password}
                onPassword={setPassword}
                errors={fieldErrors}
              />
            )}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={pending}>
                {pending ? 'Saving…' : user ? 'Save changes' : 'Create user'}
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
