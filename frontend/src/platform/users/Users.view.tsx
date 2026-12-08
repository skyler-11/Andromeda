import { PlusIcon } from '@heroicons/react/20/solid'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import type { CurrentUser } from '@/platform/auth/auth.api'
import { useCurrentUser } from '@/platform/auth/auth.hook'
import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { Alert, Badge, Button, DataTable, Field, Input, PageHeader, Pagination, type Column } from '@/platform/ui'

import { ResetPassword } from './ResetPassword.view'
import { UserForm } from './UserForm.view'
import type { ManagedUser } from './users.api'
import { useUsers } from './users.hook'

type Panel =
  | { kind: 'create' }
  | { kind: 'edit'; user: ManagedUser }
  | { kind: 'reset'; user: ManagedUser }

// The API rejects pages beyond this; refining the search is the way to reach further results.
const MAX_PAGE = 10000

const COLUMNS: Column<ManagedUser>[] = [
  { key: 'name', header: 'Name', rowHeader: true, cell: (user) => user.displayName },
  { key: 'username', header: 'Username', cell: (user) => user.username },
  { key: 'email', header: 'Email', cell: (user) => user.email ?? '-' },
  { key: 'role', header: 'Role', cell: (user) => user.role },
  {
    key: 'status',
    header: 'Status',
    cell: (user) => (
      <div className="flex flex-col items-start gap-1">
        <Badge tone={user.isActive ? 'success' : 'neutral'}>{user.isActive ? 'Active' : 'Inactive'}</Badge>
        {user.mustChangePassword && <span>Password change required</span>}
        {user.lockedUntil && <span>Lock until {new Date(user.lockedUntil).toLocaleString()}</span>}
      </div>
    ),
  },
]

/** Rendered behind `RequireRole minRole="ADMIN"`, which shows the 403 page to other users. */
export function UserManagementPage() {
  const actor = useCurrentUser()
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

  const rowActions = (user: ManagedUser) => (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Edit ${user.username}`}
        disabled={busy}
        onClick={(event) => openPanel({ kind: 'edit', user }, event.currentTarget)}
      >
        Edit
      </Button>
      <Button variant="ghost" size="sm" aria-label={`Unlock ${user.username}`} disabled={busy} onClick={() => void unlock(user)}>
        {unlocking === user.id ? 'Unlocking…' : 'Unlock'}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Reset password for ${user.username}`}
        disabled={busy}
        onClick={(event) => openPanel({ kind: 'reset', user }, event.currentTarget)}
      >
        Reset password
      </Button>
    </>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="User management"
        titleRef={titleRef}
        actions={
          <Button icon={PlusIcon} disabled={busy} onClick={(event) => openPanel({ kind: 'create' }, event.currentTarget)}>
            Add user
          </Button>
        }
      />
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <FormError message={actionError} />
      {panel?.kind === 'create' && (
        <UserForm actor={actor} create={users.create} update={users.update} onCancel={closePanel} onSaved={saved} />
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
        <Field label="Search users" id="user-search" className="min-w-48 flex-1">
          <Input
            type="search"
            maxLength={100}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            disabled={busy}
          />
        </Field>
        <Button type="submit" variant="outline" disabled={busy}>
          Search
        </Button>
      </form>
      {users.list.status === 'error' ? (
        <div className="space-y-2">
          <FormError message={errorMessage(users.list.error)} />
          <Button variant="outline" onClick={users.reload} disabled={busy}>
            Retry
          </Button>
        </div>
      ) : (
        <DataTable
          caption="Users"
          columns={COLUMNS}
          rows={page?.items ?? []}
          rowKey={(user) => user.id}
          loading={users.list.status === 'loading'}
          loadingLabel="Loading users…"
          empty="No users found."
          actions={rowActions}
        />
      )}
      {page && (
        <>
          <Pagination
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            itemLabel={{ one: 'user', other: 'users' }}
            maxPage={MAX_PAGE}
            disabled={busy}
            onPageChange={users.goToPage}
          />
          {page.totalPages > MAX_PAGE && (
            <p className="text-sm text-fg-muted">Refine your search to see results beyond 10,000 pages.</p>
          )}
        </>
      )}
    </div>
  )
}
