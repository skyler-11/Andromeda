import { useEffect, useRef, useState, type FormEvent } from 'react'

import type { CurrentUser, Role } from '@/platform/auth/auth.api'
import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { Button, Card, CardBody, Checkbox, Field, Input, Select } from '@/platform/ui'

import type { CreateUserRequest, ManagedUser, UpdateUserRequest } from './users.api'

type Props = {
  actor: CurrentUser
  user?: ManagedUser
  create: (body: CreateUserRequest) => Promise<ManagedUser>
  update: (userId: number, body: UpdateUserRequest) => Promise<ManagedUser>
  onCancel: () => void
  onSaved: (message: string) => void
}

export function UserForm({ actor, user, create, update, onCancel, onSaved }: Props) {
  const [username, setUsername] = useState(user?.username ?? '')
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [role, setRole] = useState<Role>(user?.role ?? 'USER')
  const [isActive, setIsActive] = useState(user?.isActive ?? true)
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const allowedRoles: Role[] = actor.role === 'SUPER_ADMIN' ? ['USER', 'ADMIN', 'SUPER_ADMIN'] : ['USER']

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(undefined)
    if (!user && !username.trim()) {
      setError('Enter a username.')
      return
    }
    if (!displayName.trim()) {
      setError('Enter a display name.')
      return
    }
    setPending(true)
    try {
      const saved = user
        ? await update(user.id, { displayName: displayName.trim(), email: email.trim() || null, role, isActive })
        : await create({
            username: username.trim(),
            displayName: displayName.trim(),
            email: email.trim() || null,
            role,
            temporaryPassword: password,
          })
      onSaved(user ? `Updated ${saved.username}.` : `Created ${saved.username}.`)
    } catch (caught) {
      setError(errorMessage(caught))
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
        <form onSubmit={submit} className="mt-4 max-w-md space-y-4">
          <FormError message={error} />
          <fieldset disabled={pending} className="space-y-4">
            {!user && (
              <Field label="Username" id="user-username">
                <Input value={username} onChange={(event) => setUsername(event.target.value)} maxLength={150} required />
              </Field>
            )}
            <Field label="Display name" id="user-display-name">
              <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={200} required />
            </Field>
            <Field label="Email (optional)" id="user-email">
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
              <Field
                label="Temporary password"
                id="user-temporary-password"
                hint="The user must change this password at their next sign-in."
              >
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
