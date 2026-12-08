import { useEffect, useRef, useState, type FormEvent } from 'react'

import type { CurrentUser, Role } from '@/platform/auth/auth.api'
import { errorMessage, inputClass, labelClass } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'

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
    <section aria-labelledby="user-form-heading" className="rounded-md border border-slate-200 bg-white p-5">
      <h2 id="user-form-heading" ref={titleRef} tabIndex={-1} className="text-lg font-semibold">
        {user ? `Edit ${user.username}` : 'Add user'}
      </h2>
      <form onSubmit={submit} className="mt-4 max-w-md space-y-4">
        <FormError message={error} />
        <fieldset disabled={pending} className="space-y-4">
          {!user && (
            <div className="space-y-1">
              <label htmlFor="user-username" className={labelClass}>Username</label>
              <input
                id="user-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                maxLength={150}
                required
                className={inputClass}
              />
            </div>
          )}
          <div className="space-y-1">
            <label htmlFor="user-display-name" className={labelClass}>Display name</label>
            <input
              id="user-display-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={200}
              required
              className={inputClass}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="user-email" className={labelClass}>Email (optional)</label>
            <input
              id="user-email"
              type="text"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={320}
              className={inputClass}
            />
          </div>
          {actor.role === 'SUPER_ADMIN' && (
            <div className="space-y-1">
              <label htmlFor="user-role" className={labelClass}>Role</label>
              <select
                id="user-role"
                value={role}
                onChange={(event) => {
                  const selected = allowedRoles.find((candidate) => candidate === event.target.value)
                  if (selected) setRole(selected)
                  else setError('Select a valid role.')
                }}
                className={inputClass}
              >
                {allowedRoles.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </div>
          )}
          {user ? (
            <div className="space-y-1">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
                Account active
              </label>
              <p className="text-sm text-slate-600">Deactivating an account signs out all of its sessions.</p>
              {user.id === actor.id && (
                <p className="text-sm text-slate-600">Changes to your role or status take effect immediately.</p>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              <label htmlFor="user-temporary-password" className={labelClass}>Temporary password</label>
              <input
                id="user-temporary-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                maxLength={1024}
                required
                className={inputClass}
              />
              <p className="text-sm text-slate-600">The user must change this password at their next sign-in.</p>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60">
              {pending ? 'Saving…' : user ? 'Save changes' : 'Create user'}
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
