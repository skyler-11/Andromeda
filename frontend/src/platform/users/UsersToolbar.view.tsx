import { ArrowDownTrayIcon, ChevronDownIcon, MagnifyingGlassIcon } from '@heroicons/react/20/solid'
import { useState, type FormEvent } from 'react'

import type { Role } from '@/platform/auth/auth.api'
import { Button, Dropdown, Field, Input, Select, Spinner } from '@/platform/ui'

import { USER_STATUSES, type UserExportFormat, type UserListQuery } from './users.api'
import { USERS_TEXT } from './users.messages'
import { hasFilters } from './users.params'

const TEXT = USERS_TEXT.filters
const ROLES: Role[] = ['USER', 'ADMIN', 'SUPER_ADMIN']
const ROLE_OPTIONS = [{ value: '', label: TEXT.allRoles }, ...ROLES.map((role) => ({ value: role, label: USERS_TEXT.roles[role] }))]
const STATUS_OPTIONS = [{ value: '', label: TEXT.allStatuses }, ...USER_STATUSES.map((status) => ({ value: status, label: TEXT.statuses[status] }))]
const EXPORT_FORMATS: UserExportFormat[] = ['csv', 'xlsx']

type Props = {
  query: UserListQuery
  /** Administrators only see `USER` accounts, so the role filter is for super admins. */
  canFilterRole: boolean
  onChange: (patch: Partial<UserListQuery>) => void
  onClear: () => void
  exporting: boolean
  onExport: (format: UserExportFormat) => void
  disabled: boolean
}

/** Search, role and status filters, "Clear filters" and the export menu above the user list. */
export function UsersToolbar({ query, canFilterRole, onChange, onClear, exporting, onExport, disabled }: Props) {
  const [searchText, setSearchText] = useState(query.search)
  const [shownSearch, setShownSearch] = useState(query.search)
  // Back, Forward and "Clear filters" change the address; the box follows it.
  if (shownSearch !== query.search) {
    setShownSearch(query.search)
    setSearchText(query.search)
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onChange({ search: searchText.trim() })
  }

  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-3">
      <form role="search" onSubmit={search} className="flex w-full max-w-md min-w-0 items-end gap-2 sm:w-auto sm:flex-1">
        <div className="min-w-0 flex-1">
          <Field label={USERS_TEXT.searchLabel} id="user-search">
            <Input
              type="search"
              icon={MagnifyingGlassIcon}
              placeholder={USERS_TEXT.searchPlaceholder}
              maxLength={100}
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              disabled={disabled}
            />
          </Field>
        </div>
        <Button type="submit" variant="outline" disabled={disabled}>
          {USERS_TEXT.search}
        </Button>
      </form>
      {canFilterRole && (
        <div className="w-full sm:w-40">
          <Field label={TEXT.role} id="user-role-filter">
            <Select
              value={query.role ?? ''}
              options={ROLE_OPTIONS}
              disabled={disabled}
              onChange={(event) => onChange({ role: ROLES.find((role) => role === event.target.value) })}
            />
          </Field>
        </div>
      )}
      <div className="w-full sm:w-40">
        <Field label={TEXT.status} id="user-status-filter">
          <Select
            value={query.status ?? ''}
            options={STATUS_OPTIONS}
            disabled={disabled}
            onChange={(event) => onChange({ status: USER_STATUSES.find((status) => status === event.target.value) })}
          />
        </Field>
      </div>
      {hasFilters(query) && (
        <Button variant="ghost" onClick={onClear} disabled={disabled}>
          {TEXT.clear}
        </Button>
      )}
      <div className="ml-auto">
        <Dropdown
          variant="outline"
          disabled={exporting}
          trigger={
            <>
              {exporting ? <Spinner size="sm" label={null} /> : <ArrowDownTrayIcon aria-hidden="true" className="size-4" />}
              {exporting ? USERS_TEXT.export.running : USERS_TEXT.export.button}
              <ChevronDownIcon aria-hidden="true" className="size-4 text-fg-muted" />
            </>
          }
          items={EXPORT_FORMATS.map((format) => ({ label: USERS_TEXT.export.formats[format], onSelect: () => onExport(format) }))}
        />
      </div>
    </div>
  )
}
