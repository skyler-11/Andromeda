import { ComputerDesktopIcon, KeyIcon, LockOpenIcon, MagnifyingGlassIcon, PencilSquareIcon, PlusIcon } from '@heroicons/react/20/solid'
import { UsersIcon } from '@heroicons/react/24/outline'
import { useState, type FormEvent } from 'react'

import type { CurrentUser } from '@/platform/auth/auth.api'
import { useCurrentUser } from '@/platform/auth/auth.hook'
import { failureOf, type Failure } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { SESSIONS_TEXT } from '@/platform/sessions/sessions.messages'
import { Alert, Badge, Button, DataTable, EmptyState, Input, PageHeader, Pagination, type Column, type RowAction } from '@/platform/ui'

import { ResetPasswordDialog } from './ResetPassword.view'
import { UserFormDialog } from './UserForm.view'
import type { ManagedUser } from './users.api'
import { useUsers } from './users.hook'
import { USERS_TEXT as TEXT } from './users.messages'
import { UserSessionsDialog } from './UserSessionsDialog.view'

type DialogContent = { kind: 'create' } | { kind: 'edit'; user: ManagedUser } | { kind: 'reset'; user: ManagedUser }
/** The open (or closing) dialog; `key` gives every opening a fresh form. */
type DialogState = { content: DialogContent; open: boolean; key: number }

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
        {TEXT.status.locked}
      </Badge>
      {user.requiresUnlock ? (
        <span className="text-xs font-medium text-danger-soft-fg">{TEXT.status.needsAdminUnlock}</span>
      ) : (
        user.lockedUntil && (
          <span className="text-xs text-danger-soft-fg">{TEXT.status.lockedUntil(new Date(user.lockedUntil).toLocaleString())}</span>
        )
      )}
    </>
  )
}

const COLUMNS: Column<ManagedUser>[] = [
  {
    key: 'name',
    header: TEXT.columns.name,
    rowHeader: true,
    // The email sits under the name (one column instead of two), so the table fits without wrapping addresses.
    cell: (user) => (
      <span className="block min-w-0">
        <span className="block">{user.displayName}</span>
        {user.email && (
          <span className="block max-w-72 truncate text-xs font-normal text-fg-muted" title={user.email}>
            <span className="sr-only">{TEXT.columns.email}: </span>
            {user.email}
          </span>
        )}
      </span>
    ),
  },
  { key: 'username', header: TEXT.columns.username, className: 'max-md:hidden', cell: (user) => <span className="text-fg-muted">{user.username}</span> },
  {
    key: 'role',
    header: TEXT.columns.role,
    className: 'whitespace-nowrap max-sm:hidden',
    // A readable pill; the API value stays on the element for scripts and tests.
    cell: (user) => (
      <Badge tone="neutral" data-role={user.role}>
        {TEXT.roles[user.role]}
      </Badge>
    ),
  },
  {
    key: 'status',
    header: TEXT.columns.status,
    cell: (user) => (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge dot tone={user.isActive ? 'success' : 'neutral'}>
          {user.isActive ? TEXT.active : TEXT.inactive}
        </Badge>
        {user.mustChangePassword && <span className="text-xs text-fg-muted">{TEXT.passwordChangeRequired}</span>}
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
  const [searched, setSearched] = useState('')
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [notice, setNotice] = useState<string>()
  const [actionError, setActionError] = useState<Failure>()
  const [unlocking, setUnlocking] = useState<number | null>(null)
  const [sessionsFor, setSessionsFor] = useState<ManagedUser | null>(null)
  const busy = unlocking !== null
  const page = users.list.status === 'ready' ? users.list.data : undefined

  function openDialog(content: DialogContent) {
    setNotice(undefined)
    setActionError(undefined)
    setDialog((current) => ({ content, open: true, key: (current?.key ?? 0) + 1 }))
  }

  // Kept mounted while it animates out; focus returns to the button that opened it.
  const closeDialog = () => setDialog((current) => current && { ...current, open: false })

  function saved(message?: string) {
    closeDialog()
    setNotice(message)
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice(undefined)
    setActionError(undefined)
    setSearched(searchText.trim())
    users.search(searchText)
  }

  async function unlock(user: ManagedUser) {
    setNotice(undefined)
    setActionError(undefined)
    setUnlocking(user.id)
    try {
      const { user: unlocked } = await users.unlock(user.id)
      setNotice(TEXT.unlocked(unlocked.username))
    } catch (caught) {
      setActionError(failureOf(caught))
    } finally {
      setUnlocking(null)
    }
  }

  const rowActions = (user: ManagedUser): RowAction[] => [
    { label: TEXT.actions.edit(user.username), icon: PencilSquareIcon, disabled: busy, onSelect: () => openDialog({ kind: 'edit', user }) },
    {
      label: TEXT.actions.unlock(user.username),
      icon: LockOpenIcon,
      loading: unlocking === user.id,
      disabled: busy,
      unavailable: isLocked(user) ? undefined : TEXT.notLocked(user.username),
      onSelect: () => void unlock(user),
    },
    { label: SESSIONS_TEXT.userAction(user.username), icon: ComputerDesktopIcon, disabled: busy, onSelect: () => setSessionsFor(user) },
    { label: TEXT.actions.reset(user.username), icon: KeyIcon, disabled: busy, onSelect: () => openDialog({ kind: 'reset', user }) },
  ]

  const content = dialog?.content
  return (
    <div className="space-y-6">
      <PageHeader
        title={TEXT.title}
        description={TEXT.description}
        actions={
          <Button icon={PlusIcon} disabled={busy} onClick={() => openDialog({ kind: 'create' })}>
            {TEXT.addUser}
          </Button>
        }
      />
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <FormError failure={actionError} />
      <form role="search" onSubmit={search} className="flex flex-wrap items-center gap-2">
        <label htmlFor="user-search" className="sr-only">
          {TEXT.searchLabel}
        </label>
        <div className="w-full max-w-sm min-w-48 flex-1">
          <Input
            id="user-search"
            type="search"
            icon={MagnifyingGlassIcon}
            placeholder={TEXT.searchPlaceholder}
            maxLength={100}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            disabled={busy}
          />
        </div>
        <Button type="submit" variant="outline" disabled={busy}>
          {TEXT.search}
        </Button>
      </form>
      {users.list.status === 'error' ? (
        <div className="space-y-2">
          <FormError error={users.list.error} />
          <Button variant="outline" onClick={users.reload} disabled={busy}>
            {TEXT.retry}
          </Button>
        </div>
      ) : (
        <DataTable
          caption={TEXT.caption}
          columns={COLUMNS}
          rows={page?.items ?? []}
          rowKey={(user) => user.id}
          rowLabel={(user) => user.username}
          loading={users.list.status === 'loading'}
          loadingLabel={TEXT.loading}
          empty={<EmptyState icon={UsersIcon} title={TEXT.empty} description={searched ? TEXT.emptySearch : undefined} />}
          rowActions={rowActions}
        />
      )}
      {page && page.totalPages > 0 && (
        <>
          <Pagination
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            itemLabel={TEXT.itemLabel}
            maxPage={MAX_PAGE}
            disabled={busy || users.updating}
            onPageChange={users.goToPage}
          />
          {page.totalPages > MAX_PAGE && <p className="text-sm text-fg-muted">{TEXT.beyondLastPage}</p>}
        </>
      )}
      {dialog && content?.kind === 'reset' && (
        <ResetPasswordDialog
          key={dialog.key}
          open={dialog.open}
          user={content.user}
          passwordLinks={passwordLinks}
          resetPassword={users.resetPassword}
          onClose={closeDialog}
          onSaved={saved}
        />
      )}
      {dialog && content && content.kind !== 'reset' && (
        <UserFormDialog
          key={dialog.key}
          open={dialog.open}
          actor={actor}
          user={content.kind === 'edit' ? content.user : undefined}
          passwordLinks={passwordLinks}
          create={users.create}
          update={users.update}
          onClose={closeDialog}
          onSaved={saved}
        />
      )}
      <UserSessionsDialog user={sessionsFor} onClose={() => setSessionsFor(null)} />
    </div>
  )
}
