import { ComputerDesktopIcon, KeyIcon, LockOpenIcon, PencilSquareIcon, PlusIcon } from '@heroicons/react/20/solid'
import { UsersIcon } from '@heroicons/react/24/outline'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import type { CurrentUser, Role } from '@/platform/auth/auth.api'
import { useCurrentUser } from '@/platform/auth/auth.hook'
import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { SESSIONS_TEXT } from '@/platform/sessions/sessions.messages'
import { Alert, Badge, Button, Card, DataTable, Field, IconButton, Input, PageHeader, Pagination, type Column, type Tint } from '@/platform/ui'

import { ResetPassword } from './ResetPassword.view'
import { UserForm } from './UserForm.view'
import type { ManagedUser } from './users.api'
import { useUsers } from './users.hook'
import { USERS_TEXT } from './users.messages'
import { UserSessionsDialog } from './UserSessionsDialog.view'

type Panel =
  | { kind: 'create' }
  | { kind: 'edit'; user: ManagedUser }
  | { kind: 'reset'; user: ManagedUser }

// The API rejects pages beyond this; refining the search is the way to reach further results.
const MAX_PAGE = 10000

/** Locked by an administrator-only lock, or by a per-network lock that has not yet expired. */
function isLocked(user: ManagedUser, now = Date.now()): boolean {
  return user.requiresUnlock || (user.lockedUntil !== null && new Date(user.lockedUntil).getTime() > now)
}

function LockStatus({ user }: { user: ManagedUser }) {
  if (!isLocked(user)) return null
  return (
    <>
      <Badge dot tone="danger">
        {USERS_TEXT.status.locked}
      </Badge>
      {user.requiresUnlock ? (
        <span className="text-xs font-medium text-danger-soft-fg">{USERS_TEXT.status.needsAdminUnlock}</span>
      ) : (
        user.lockedUntil && (
          <span className="text-xs text-danger-soft-fg">
            {USERS_TEXT.status.lockedUntil(new Date(user.lockedUntil).toLocaleString())}
          </span>
        )
      )}
    </>
  )
}

const ROLE_TINTS: Record<Role, Tint> = { USER: 'neutral', ADMIN: 'info', SUPER_ADMIN: 'secondary' }

const COLUMNS: Column<ManagedUser>[] = [
  { key: 'name', header: 'Name', rowHeader: true, className: 'whitespace-nowrap', cell: (user) => user.displayName },
  { key: 'username', header: 'Username', className: 'whitespace-nowrap', cell: (user) => user.username },
  { key: 'email', header: 'Email', className: 'whitespace-nowrap', cell: (user) => <span className="text-fg-muted">{user.email ?? '-'}</span> },
  { key: 'role', header: 'Role', cell: (user) => <Badge tone={ROLE_TINTS[user.role]}>{user.role}</Badge> },
  {
    key: 'status',
    header: 'Status',
    className: 'whitespace-nowrap',
    cell: (user) => (
      <div className="flex flex-col items-start gap-1">
        <Badge dot tone={user.isActive ? 'success' : 'neutral'}>{user.isActive ? 'Active' : 'Inactive'}</Badge>
        {user.mustChangePassword && <span className="text-xs text-fg-muted">Password change required</span>}
        <LockStatus user={user} />
      </div>
    ),
  },
]

type PageProps = {
  /** From `/meta`: offer emailed set-password links as well as temporary passwords. */
  passwordLinks?: boolean
}

/** Rendered behind `RequireRole minRole="ADMIN"`, which shows the 403 page to other users. */
export function UserManagementPage({ passwordLinks = false }: PageProps) {
  const actor = useCurrentUser()
  return <UsersScreen actor={actor} passwordLinks={passwordLinks} />
}

function UsersScreen({ actor, passwordLinks }: { actor: CurrentUser; passwordLinks: boolean }) {
  const users = useUsers()
  const [searchText, setSearchText] = useState('')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [notice, setNotice] = useState<string>()
  const [actionError, setActionError] = useState<string>()
  const [unlocking, setUnlocking] = useState<number | null>(null)
  const [sessionsFor, setSessionsFor] = useState<ManagedUser | null>(null)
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

  function saved(message?: string) {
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
      const { user: unlocked } = await users.unlock(user.id)
      setNotice(`Unlocked ${unlocked.username}.`)
    } catch (caught) {
      setActionError(errorMessage(caught))
    } finally {
      setUnlocking(null)
    }
  }

  const rowActions = (user: ManagedUser) => (
    <>
      <IconButton
        icon={PencilSquareIcon}
        size="sm"
        label={`Edit ${user.username}`}
        disabled={busy}
        onClick={(event) => openPanel({ kind: 'edit', user }, event.currentTarget)}
      />
      {isLocked(user) ? (
        <IconButton
          icon={LockOpenIcon}
          size="sm"
          label={`Unlock ${user.username}`}
          loading={unlocking === user.id}
          disabled={busy}
          onClick={() => void unlock(user)}
        />
      ) : (
        // aria-disabled, not disabled: the button stays focusable so the reason can be read.
        <IconButton
          icon={LockOpenIcon}
          size="sm"
          label={`Unlock ${user.username}`}
          tooltip={USERS_TEXT.notLocked(user.username)}
          tooltipAlign="end"
          aria-disabled="true"
        />
      )}
      <IconButton
        icon={ComputerDesktopIcon}
        size="sm"
        label={SESSIONS_TEXT.userAction(user.username)}
        disabled={busy}
        onClick={() => setSessionsFor(user)}
      />
      <IconButton
        icon={KeyIcon}
        size="sm"
        label={`Reset password for ${user.username}`}
        disabled={busy}
        onClick={(event) => openPanel({ kind: 'reset', user }, event.currentTarget)}
      />
    </>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="User management"
        description="Accounts, roles and sign-in access."
        icon={UsersIcon}
        tint="secondary"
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
        <UserForm
          actor={actor}
          passwordLinks={passwordLinks}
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
          passwordLinks={passwordLinks}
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
          passwordLinks={passwordLinks}
          resetPassword={users.resetPassword}
          onCancel={closePanel}
          onSaved={saved}
        />
      )}
      <Card>
        <form onSubmit={search} className="flex flex-wrap items-end gap-3 px-6 py-5">
          <Field label="Search users" id="user-search" className="max-w-md min-w-48 flex-1">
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
      </Card>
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
      <UserSessionsDialog user={sessionsFor} onClose={() => setSessionsFor(null)} />
    </div>
  )
}
