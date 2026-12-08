import { useEffect, useRef, useState, type FormEvent } from 'react'

import type { CurrentUser } from '@/platform/auth/auth.api'
import { useCurrentUser } from '@/platform/auth/auth.hook'
import { errorMessage, inputClass, labelClass } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'

import { ResetPassword } from './ResetPassword.view'
import { UserForm } from './UserForm.view'
import type { ManagedUser } from './users.api'
import { canManageUsers, useUsers } from './users.hook'

type Panel =
  | { kind: 'create' }
  | { kind: 'edit'; user: ManagedUser }
  | { kind: 'reset'; user: ManagedUser }

const actionClass = 'text-sm font-medium text-slate-700 underline hover:text-slate-900 disabled:opacity-50'

export function UserManagementPage() {
  const actor = useCurrentUser()
  if (!canManageUsers(actor.role)) {
    return (
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold">Access denied</h1>
        <p>You do not have permission to manage users.</p>
      </section>
    )
  }
  return <UsersScreen actor={actor} />
}

function UsersScreen({ actor }: { actor: CurrentUser }) {
  const users = useUsers()
  const [searchText, setSearchText] = useState('')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [notice, setNotice] = useState<string>()
  const [actionError, setActionError] = useState<string>()
  const [unlocking, setUnlocking] = useState<number | null>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const restoreFocus = useRef(false)
  const busy = panel !== null || unlocking !== null
  const page = users.list.status === 'ready' ? users.list.data : undefined

  useEffect(() => {
    if (panel === null && restoreFocus.current) {
      triggerRef.current?.focus()
      restoreFocus.current = false
    }
  }, [panel])

  function openPanel(next: Panel, trigger: HTMLButtonElement) {
    triggerRef.current = trigger
    setNotice(undefined)
    setActionError(undefined)
    setPanel(next)
  }

  function closePanel() {
    restoreFocus.current = true
    setPanel(null)
  }

  function saved(message: string) {
    setPanel(null)
    setNotice(message)
    titleRef.current?.focus()
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice(undefined)
    setActionError(undefined)
    users.search(searchText)
  }

  async function unlock(user: ManagedUser) {
    setNotice(undefined)
    setActionError(undefined)
    setUnlocking(user.id)
    try {
      const unlocked = await users.unlock(user.id)
      setNotice(`Unlocked ${unlocked.username}.`)
    } catch (caught) {
      setActionError(errorMessage(caught))
    } finally {
      setUnlocking(null)
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 ref={titleRef} tabIndex={-1} className="text-2xl font-semibold">User management</h1>
        <button
          type="button"
          disabled={busy}
          onClick={(event) => openPanel({ kind: 'create' }, event.currentTarget)}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
        >
          Add user
        </button>
      </div>
      {notice && (
        <p role="status" className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          {notice}
        </p>
      )}
      <FormError message={actionError} />
      {panel?.kind === 'create' && (
        <UserForm
          actor={actor}
          create={users.create}
          update={users.update}
          onCancel={closePanel}
          onSaved={saved}
        />
      )}
      {panel?.kind === 'edit' && (
        <UserForm
          key={panel.user.id}
          actor={actor}
          user={panel.user}
          create={users.create}
          update={users.update}
          onCancel={closePanel}
          onSaved={saved}
        />
      )}
      {panel?.kind === 'reset' && (
        <ResetPassword
          key={panel.user.id}
          user={panel.user}
          resetPassword={users.resetPassword}
          onCancel={closePanel}
          onSaved={saved}
        />
      )}
      <form onSubmit={search} className="flex max-w-lg flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1 space-y-1">
          <label htmlFor="user-search" className={labelClass}>Search users</label>
          <input
            id="user-search"
            type="search"
            maxLength={100}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            disabled={busy}
            className={inputClass}
          />
        </div>
        <button type="submit" disabled={busy} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium disabled:opacity-60">
          Search
        </button>
      </form>
      {users.list.status === 'loading' && <p role="status">Loading users…</p>}
      {users.list.status === 'error' && (
        <div className="space-y-2">
          <FormError message={errorMessage(users.list.error)} />
          <button type="button" onClick={users.reload} disabled={busy} className={actionClass}>Retry</button>
        </div>
      )}
      {page && (
        <>
          {page.items.length === 0 ? (
            <p>No users found.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-700">
                  <tr>
                    <th scope="col" className="px-4 py-3">Name</th>
                    <th scope="col" className="px-4 py-3">Username</th>
                    <th scope="col" className="px-4 py-3">Email</th>
                    <th scope="col" className="px-4 py-3">Role</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {page.items.map((user) => (
                    <tr key={user.id} className="border-t border-slate-200">
                      <th scope="row" className="px-4 py-3 font-medium">{user.displayName}</th>
                      <td className="px-4 py-3">{user.username}</td>
                      <td className="px-4 py-3">{user.email ?? '-'}</td>
                      <td className="px-4 py-3">{user.role}</td>
                      <td className="px-4 py-3">
                        <div>{user.isActive ? 'Active' : 'Inactive'}</div>
                        {user.mustChangePassword && <div>Password change required</div>}
                        {user.lockedUntil && <div>Lock until {new Date(user.lockedUntil).toLocaleString()}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            aria-label={`Edit ${user.username}`}
                            disabled={busy}
                            onClick={(event) => openPanel({ kind: 'edit', user }, event.currentTarget)}
                            className={actionClass}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            aria-label={`Unlock ${user.username}`}
                            disabled={busy}
                            onClick={() => void unlock(user)}
                            className={actionClass}
                          >
                            {unlocking === user.id ? 'Unlocking…' : 'Unlock'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Reset password for ${user.username}`}
                            disabled={busy}
                            onClick={(event) => openPanel({ kind: 'reset', user }, event.currentTarget)}
                            className={actionClass}
                          >
                            Reset password
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              Page {page.page}{page.totalPages > 0 && ` of ${page.totalPages}`} - {page.total}{' '}
              {page.total === 1 ? 'user' : 'users'}
            </span>
            <button
              type="button"
              disabled={busy || page.page <= 1}
              onClick={() => users.goToPage(page.page - 1)}
              className={actionClass}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={busy || page.page >= page.totalPages || page.page >= 10000}
              onClick={() => users.goToPage(page.page + 1)}
              className={actionClass}
            >
              Next
            </button>
          </div>
          {page.totalPages > 10000 && (
            <p className="text-sm text-slate-600">Refine your search to see results beyond 10,000 pages.</p>
          )}
        </>
      )}
    </section>
  )
}
