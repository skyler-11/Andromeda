import { ComputerDesktopIcon, KeyIcon, LockOpenIcon, PencilSquareIcon, PlusIcon, TrashIcon } from '@heroicons/react/20/solid'
import { UsersIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'

import { downloadFile } from '@/platform/api/download'
import type { CurrentUser } from '@/platform/auth/auth.api'
import { useCurrentUser } from '@/platform/auth/auth.hook'
import { failureOf, toastFailure, type Failure } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { ControlCenterPageHeader } from '@/platform/control-center/ControlCenterPageHeader.view'
import { SESSIONS_TEXT } from '@/platform/sessions/sessions.messages'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Pagination,
  initials,
  useToast,
  type Column,
  type RowAction,
  type SortState,
} from '@/platform/ui'

import { BulkActionBar, BulkFailuresDialog } from './BulkActions.view'
import { ResetPasswordDialog } from './ResetPassword.view'
import { CreatedAt, LastSignIn, RowCheckbox, SelectAllCheckbox, UserStatusCell } from './UserCells.view'
import { UserFormDialog } from './UserForm.view'
import { USER_EXPORT_LIMIT, USER_SORTS, userExportUrl, type BulkAction, type ManagedUser, type UserExportFormat } from './users.api'
import { userChangeFailure } from './users.errors'
import { useUserListParams, useUsers } from './users.hook'
import { USERS_TEXT as TEXT } from './users.messages'
import { hasFilters, MAX_PAGE, writeUserParams } from './users.params'
import { bulkFailures, bulkSummary, isLocked, type BulkFailure } from './users.status'
import { UserSessionsDialog } from './UserSessionsDialog.view'
import { UsersToolbar } from './UsersToolbar.view'

type DialogContent = { kind: 'create' } | { kind: 'edit'; user: ManagedUser } | { kind: 'reset'; user: ManagedUser }
/** The open (or closing) dialog; `key` gives every opening a fresh form. */
type DialogState = { content: DialogContent; open: boolean; key: number }

type Confirmation = { kind: 'delete'; user: ManagedUser } | { kind: 'bulk'; action: BulkAction; users: ManagedUser[] }
/** Kept while the confirmation animates out, so its text does not vanish first. */
type ConfirmState = { confirmation: Confirmation; open: boolean }

/** Selected account IDs, for the list query they were chosen in; another filter, sort or page starts afresh. */
type Selection = { query: string; ids: ReadonlySet<number> }

const NO_IDS: ReadonlySet<number> = new Set()

function confirmText(confirmation: Confirmation) {
  if (confirmation.kind === 'delete') {
    const { username } = confirmation.user
    return { title: TEXT.delete.title(username), message: TEXT.delete.message, confirmLabel: TEXT.delete.confirm, tone: 'danger' as const }
  }
  const { action, users } = confirmation
  return {
    title: TEXT.bulk.titles[action](users.length),
    message: TEXT.bulk.messages[action],
    confirmLabel: TEXT.bulk.labels[action],
    tone: action === 'delete' ? ('danger' as const) : ('primary' as const),
  }
}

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
  const params = useUserListParams()
  const { query } = params
  const users = useUsers(query)
  const toast = useToast()
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [notice, setNotice] = useState<string>()
  const [actionError, setActionError] = useState<Failure>()
  const [unlocking, setUnlocking] = useState<number | null>(null)
  const [sessionsFor, setSessionsFor] = useState<ManagedUser | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [running, setRunning] = useState(false)
  const [failures, setFailures] = useState<{ items: BulkFailure[]; open: boolean }>({ items: [], open: false })
  const [exporting, setExporting] = useState(false)
  const queryKey = writeUserParams(query).toString()
  const [selection, setSelection] = useState<Selection>({ query: queryKey, ids: NO_IDS })
  const busy = unlocking !== null || running
  const page = users.list.status === 'ready' ? users.list.data : undefined
  const rows = page?.items ?? []
  // Your own row is never selectable: the server refuses to deactivate or delete it.
  const selectable = rows.filter((user) => user.id !== actor.id)
  const selectedIds = selection.query === queryKey ? selection.ids : NO_IDS
  const selected = selectable.filter((user) => selectedIds.has(user.id))

  const select = (ids: Iterable<number>) => setSelection({ query: queryKey, ids: new Set(ids) })
  const toggle = (user: ManagedUser, checked: boolean) =>
    select(checked ? [...selectedIds, user.id] : [...selectedIds].filter((id) => id !== user.id))

  function clearMessages() {
    setNotice(undefined)
    setActionError(undefined)
  }

  function openDialog(content: DialogContent) {
    clearMessages()
    setDialog((current) => ({ content, open: true, key: (current?.key ?? 0) + 1 }))
  }

  // Kept mounted while it animates out; focus returns to the button that opened it.
  const closeDialog = () => setDialog((current) => current && { ...current, open: false })

  function saved(message?: string) {
    closeDialog()
    setNotice(message)
  }

  function ask(confirmation: Confirmation) {
    clearMessages()
    setConfirm({ confirmation, open: true })
  }

  const closeConfirm = () => setConfirm((current) => current && { ...current, open: false })

  async function unlock(user: ManagedUser) {
    clearMessages()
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

  async function deleteOne(user: ManagedUser) {
    try {
      const outcome = await users.remove(user.id)
      toast.success(outcome === 'deleted' ? TEXT.delete.deleted(user.username) : TEXT.delete.anonymised(user.username))
      select([...selectedIds].filter((id) => id !== user.id))
    } catch (caught) {
      const failure = userChangeFailure(caught, 'delete')
      toast.error(failure.message, { reference: failure.reference })
    }
  }

  async function runBulk(action: BulkAction, chosen: ManagedUser[]) {
    try {
      const result = await users.bulk(action, chosen.map((user) => user.id))
      const summary = bulkSummary(action, result)
      if (result.failed > 0) toast.error(summary)
      else toast.success(summary)
      const failed = bulkFailures(result, new Map(chosen.map((user) => [user.id, user])))
      // Accounts that failed stay selected, ready for another try.
      select(failed.map((failure) => failure.userId))
      if (failed.length > 0) setFailures({ items: failed, open: true })
    } catch (caught) {
      toastFailure(toast, caught)
    }
  }

  async function confirmed() {
    if (!confirm) return
    const { confirmation } = confirm
    setRunning(true)
    try {
      if (confirmation.kind === 'delete') await deleteOne(confirmation.user)
      else await runBulk(confirmation.action, confirmation.users)
    } finally {
      setRunning(false)
      closeConfirm()
    }
  }

  async function exportUsers(format: UserExportFormat) {
    // The server refuses (400) more rows than this; a download link would save that answer as a file.
    if (page && page.total > USER_EXPORT_LIMIT) {
      toast.error(TEXT.export.tooLarge)
      return
    }
    setExporting(true)
    try {
      await downloadFile(userExportUrl(format, query))
    } finally {
      setExporting(false)
    }
  }

  const columns: Column<ManagedUser>[] = [
    {
      key: 'select',
      header: <SelectAllCheckbox selected={selected.length} selectable={selectable.length} onChange={(checked) => select(checked ? selectable.map((user) => user.id) : [])} />,
      className: 'w-px',
      cell: (user) => <RowCheckbox user={user} self={user.id === actor.id} checked={selectedIds.has(user.id)} onChange={(checked) => toggle(user, checked)} />,
    },
    {
      key: 'displayName',
      header: TEXT.columns.name,
      rowHeader: true,
      sortable: true,
      // The email sits under the name (one column instead of two), so the table fits without wrapping addresses.
      cell: (user) => (
        <span className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-quiet text-xs font-semibold text-accent">
            {initials(user.displayName)}
          </span>
          <span className="block min-w-0">
            <span className="block">{user.displayName}</span>
            {user.email && (
              <span className="block max-w-72 truncate text-xs font-normal text-fg-muted" title={user.email}>
                <span className="sr-only">{TEXT.columns.email}: </span>
                {user.email}
              </span>
            )}
          </span>
        </span>
      ),
    },
    {
      key: 'username',
      header: TEXT.columns.username,
      sortable: true,
      className: 'max-md:hidden',
      cell: (user) => <span className="text-fg-muted">{user.username}</span>,
    },
    {
      key: 'role',
      header: TEXT.columns.role,
      sortable: true,
      className: 'whitespace-nowrap max-sm:hidden',
      // A readable pill; the API value stays on the element for scripts and tests.
      cell: (user) => (
        <Badge tone="neutral" data-role={user.role}>
          {TEXT.roles[user.role]}
        </Badge>
      ),
    },
    { key: 'status', header: TEXT.columns.status, cell: (user) => <UserStatusCell user={user} /> },
    { key: 'lastLoginAt', header: TEXT.columns.lastLoginAt, sortable: true, className: 'max-lg:hidden', cell: (user) => <LastSignIn at={user.lastLoginAt} /> },
    { key: 'createdAt', header: TEXT.columns.createdAt, sortable: true, className: 'max-xl:hidden', cell: (user) => <CreatedAt at={user.createdAt} /> },
  ]

  const sort: SortState = { key: query.sort, direction: query.order === 'asc' ? 'ascending' : 'descending' }
  function changeSort(next: SortState) {
    const key = USER_SORTS.find((candidate) => candidate === next.key)
    if (key) params.change({ sort: key, order: next.direction === 'ascending' ? 'asc' : 'desc' })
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
    {
      label: TEXT.delete.action(user.username),
      icon: TrashIcon,
      tone: 'danger',
      disabled: busy,
      unavailable: user.id === actor.id ? TEXT.delete.self : undefined,
      onSelect: () => ask({ kind: 'delete', user }),
    },
  ]

  const content = dialog?.content
  const confirmation = confirm ? confirmText(confirm.confirmation) : undefined
  return (
    <div className="space-y-6">
      <ControlCenterPageHeader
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
      <section aria-labelledby="accounts-heading" className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="space-y-4 p-4 sm:p-5">
          <div>
            <h2 id="accounts-heading" className="text-section text-fg">{TEXT.accounts}</h2>
            <p className="mt-1 text-sm text-fg-muted">{TEXT.accountsDescription}</p>
          </div>
          <UsersToolbar
            query={query}
            canFilterRole={params.canFilterRole}
            onChange={(patch) => {
              clearMessages()
              params.change(patch)
            }}
            onClear={params.clearFilters}
            exporting={exporting}
            onExport={(format) => void exportUsers(format)}
            disabled={busy}
          />
          {selected.length > 0 && (
            <BulkActionBar
              count={selected.length}
              pending={running && confirm?.confirmation.kind === 'bulk' ? confirm.confirmation.action : null}
              onAction={(action) => ask({ kind: 'bulk', action, users: selected })}
              onClear={() => select([])}
            />
          )}
        </div>
        {users.updating && <p role="status" className="border-t border-border px-4 py-2 text-sm text-fg-muted">{TEXT.updating}</p>}
        {users.list.status === 'error' ? (
          <div className="space-y-2 border-t border-border p-4">
            <FormError error={users.list.error} />
            <Button variant="outline" onClick={users.reload} disabled={busy}>
              {TEXT.retry}
            </Button>
          </div>
        ) : (
          <DataTable
            caption={TEXT.caption}
            columns={columns}
            rows={rows}
            rowKey={(user) => user.id}
            isRowSelected={(user) => selectedIds.has(user.id)}
            rowLabel={(user) => user.username}
            loading={users.list.status === 'loading' || users.updating}
            loadingLabel={TEXT.loading}
            empty={<EmptyState icon={UsersIcon} title={TEXT.empty} description={hasFilters(query) ? TEXT.emptySearch : undefined} />}
            rowActions={rowActions}
            compactActions
            sort={sort}
            onSortChange={changeSort}
            className="rounded-none border-x-0 border-b-0 max-sm:[--spacing-cell-x:8px]"
          />
        )}
        {page && page.totalPages > 0 && (
          <div className="space-y-2 border-t border-border p-4">
            <Pagination
              page={page.page}
              totalPages={page.totalPages}
              total={page.total}
              itemLabel={TEXT.itemLabel}
              maxPage={MAX_PAGE}
              disabled={busy || users.updating}
              onPageChange={params.goToPage}
            />
            {page.totalPages > MAX_PAGE && <p className="text-sm text-fg-muted">{TEXT.beyondLastPage}</p>}
          </div>
        )}
      </section>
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
          onDelete={(user) => {
            closeDialog()
            ask({ kind: 'delete', user })
          }}
        />
      )}
      {confirmation && (
        <ConfirmDialog
          {...confirmation}
          open={confirm?.open ?? false}
          pending={running}
          onConfirm={() => void confirmed()}
          onCancel={closeConfirm}
        />
      )}
      <BulkFailuresDialog failures={failures.items} open={failures.open} onClose={() => setFailures((current) => ({ ...current, open: false }))} />
      <UserSessionsDialog user={sessionsFor} onClose={() => setSessionsFor(null)} />
    </div>
  )
}
