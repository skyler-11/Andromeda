import { TrashIcon } from '@heroicons/react/20/solid'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import type { CurrentUser, Role } from '@/platform/auth/auth.api'
import { failureOf, type Failure } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { Button, Checkbox, Field, Input, Modal, Select, useToast } from '@/platform/ui'

import { PasswordDeliveryChoice } from './PasswordDeliveryChoice.view'
import type { CreateUserRequest, ManagedUser, SavedUser, UpdateUserRequest } from './users.api'
import {
  controlCharacterErrors,
  focusFirstInvalid,
  passwordFieldErrors,
  type PasswordFieldErrors,
  type UserFieldErrors,
  userChangeFailure,
} from './users.errors'
import { USERS_TEXT, type PasswordDelivery } from './users.messages'

const TEXT = USERS_TEXT.form

type Props = {
  open: boolean
  actor: CurrentUser
  /** The account to edit; without it the dialog adds a user. */
  user?: ManagedUser
  /** From `/meta`: whether emailed links can be sent. Without them only a temporary password is offered. */
  passwordLinks: boolean
  create: (body: CreateUserRequest) => Promise<SavedUser>
  update: (userId: number, body: UpdateUserRequest) => Promise<SavedUser>
  onClose: () => void
  onSaved: (message: string) => void
  /** Offered when editing someone else: closes this dialog and asks to confirm the deletion. */
  onDelete?: (user: ManagedUser) => void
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
        <Field label={TEXT.temporaryPassword} id="user-temporary-password" hint={TEXT.temporaryPasswordHint} error={errors.password}>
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

/**
 * Add or edit an account in a centered dialog: labels above the fields, help below, Cancel and
 * the primary action on the right. Server errors land on the field they concern.
 */
export function UserFormDialog({ open, actor, user, passwordLinks, create, update, onClose, onSaved, onDelete }: Props) {
  const toast = useToast()
  const [username, setUsername] = useState(user?.username ?? '')
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [role, setRole] = useState<Role>(user?.role ?? 'USER')
  const [isActive, setIsActive] = useState(user?.isActive ?? true)
  const [delivery, setDelivery] = useState<PasswordDelivery>(passwordLinks ? 'link' : 'password')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<Failure>()
  const [fieldErrors, setFieldErrors] = useState<UserFieldErrors>({})
  const firstField = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const allowedRoles: Role[] = actor.role === 'SUPER_ADMIN' ? ['USER', 'ADMIN', 'SUPER_ADMIN'] : ['USER']
  const byLink = !user && delivery === 'link'
  // The server refuses self role changes and self deactivation (409 USER_IS_SELF); say so up front.
  const self = user !== undefined && user.id === actor.id

  useEffect(() => {
    if (Object.keys(fieldErrors).length > 0) focusFirstInvalid(formRef.current)
  }, [fieldErrors])

  function newAccount(): CreateUserRequest {
    const base = { username: username.trim(), displayName: displayName.trim(), email: email.trim() || null, role }
    return byLink ? { ...base, sendSetupLink: true } : { ...base, sendSetupLink: false, temporaryPassword: password }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFailure(undefined)
    setFieldErrors({})
    if (!user && !username.trim()) return setFieldErrors({ username: TEXT.usernameRequired })
    if (!displayName.trim()) return setFieldErrors({ displayName: TEXT.displayNameRequired })
    if (byLink && !email.trim()) return setFieldErrors({ email: USERS_TEXT.emailRequiredForLink })
    setPending(true)
    try {
      if (user) {
        const { user: saved } = await update(user.id, { displayName: displayName.trim(), email: email.trim() || null, role, isActive })
        onSaved(USERS_TEXT.updated(saved.username))
        return
      }
      const result = await create(newAccount())
      if (byLink) toast.success(result.message)
      onSaved(USERS_TEXT.created(result.user.username))
    } catch (caught) {
      const inline = controlCharacterErrors(caught) ?? (user ? undefined : passwordFieldErrors(caught))
      if (inline) setFieldErrors(inline)
      else setFailure(user ? userChangeFailure(caught, 'edit') : failureOf(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={pending}
      title={user ? TEXT.editTitle(user.username) : TEXT.createTitle}
      description={user ? TEXT.editDescription : TEXT.createDescription}
      initialFocus={firstField}
      onSubmit={submit}
      formRef={formRef}
      footer={
        <>
          {user && onDelete && !self && (
            // Apart from Cancel and Save, so it is not pressed by habit.
            <Button variant="outline" icon={TrashIcon} onClick={() => onDelete(user)} disabled={pending} className="mr-auto">
              {USERS_TEXT.delete.button}
            </Button>
          )}
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {TEXT.cancel}
          </Button>
          <Button type="submit" loading={pending}>
            {pending ? TEXT.saving : user ? TEXT.save : TEXT.create}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormError failure={failure} />
        <fieldset disabled={pending} className="space-y-4">
          {!user && (
            <Field label={TEXT.username} id="user-username" hint={TEXT.usernameHint} error={fieldErrors.username}>
              <Input ref={firstField} value={username} onChange={(event) => setUsername(event.target.value)} maxLength={150} autoComplete="off" required />
            </Field>
          )}
          <Field label={TEXT.displayName} id="user-display-name" error={fieldErrors.displayName}>
            <Input
              ref={user ? firstField : undefined}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={200}
              required
            />
          </Field>
          <Field label={byLink ? TEXT.email : TEXT.emailOptional} id="user-email" required={byLink} error={fieldErrors.email}>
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
            <Field label={TEXT.role} id="user-role" hint={self ? TEXT.selfRole : TEXT.roleHint}>
              <Select
                value={role}
                disabled={self}
                options={allowedRoles.map((option) => ({ value: option, label: USERS_TEXT.roles[option] }))}
                onChange={(event) => {
                  const selected = allowedRoles.find((candidate) => candidate === event.target.value)
                  if (selected) setRole(selected)
                  else setFailure({ message: TEXT.invalidRole })
                }}
              />
            </Field>
          )}
          {user ? (
            <Checkbox
              label={TEXT.active}
              description={self ? TEXT.selfActive : TEXT.activeHint}
              checked={isActive}
              disabled={self}
              onChange={(event) => setIsActive(event.target.checked)}
            />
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
        </fieldset>
      </div>
    </Modal>
  )
}
