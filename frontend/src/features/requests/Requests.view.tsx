import { PlusIcon } from '@heroicons/react/20/solid'
import { InboxStackIcon } from '@heroicons/react/24/outline'
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import {
  Button,
  Card,
  CardBody,
  DataTable,
  EmptyState,
  Field,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Tabs,
  useToast,
  type Column,
} from '@/platform/ui'
import { formatDateTime } from '@/platform/ui/format'

import { NewRequestDialog } from './NewRequestDialog.view'
import { REQUEST_LIMITS, REQUEST_STATUSES, type RequestItem, type RequestScope, type SavedRequest } from './requests.api'
import { useCreateRequest, useRequestList, useRequestListParams } from './requests.hook'
import { REQUESTS_TEXT } from './requests.messages'
import { RequestStatusBadge } from './RequestStatusBadge.view'

const TEXT = REQUESTS_TEXT
const SCOPES: readonly RequestScope[] = ['mine', 'all']

const STATUS_OPTIONS = [
  { value: '', label: TEXT.allStatuses },
  ...REQUEST_STATUSES.map((status) => ({ value: status, label: TEXT.statuses[status] })),
]

/** Router state that lets the detail page link back to the same tab, filters and page. */
export type BackToList = { backTo: string }

function columnsFor(scope: RequestScope, backTo: BackToList): Column<RequestItem>[] {
  const columns: (Column<RequestItem> | false)[] = [
    {
      key: 'title',
      header: TEXT.columns.title,
      rowHeader: true,
      className: 'min-w-48 break-words',
      cell: (item) => (
        <Link to={`/requests/${item.id}`} state={backTo} className="font-medium text-accent underline-offset-2 hover:underline">
          {item.title}
        </Link>
      ),
    },
    { key: 'category', header: TEXT.columns.category, cell: (item) => TEXT.categories[item.category] },
    { key: 'status', header: TEXT.columns.status, cell: (item) => <RequestStatusBadge status={item.status} /> },
    scope === 'all' && {
      key: 'requester',
      header: TEXT.columns.requester,
      className: 'whitespace-nowrap',
      cell: (item) => item.requester.displayName,
    },
    {
      key: 'submitted',
      header: TEXT.columns.submitted,
      className: 'whitespace-nowrap',
      cell: (item) => <time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>,
    },
  ]
  return columns.filter((column) => column !== false)
}

type ListProps = { params: ReturnType<typeof useRequestListParams>; onNew: () => void }

/** One tab: filters, the table and paging for the query in the address bar. */
function RequestList({ params, onNew }: ListProps) {
  const { query } = params
  const { list, updating, reload } = useRequestList(query)
  const location = useLocation()
  const [searchText, setSearchText] = useState(query.search)
  const page = list.status === 'ready' ? list.data : undefined
  const review = query.scope === 'all'
  const backTo = `${location.pathname}${location.search}`
  const columns = useMemo(() => columnsFor(query.scope, { backTo }), [query.scope, backTo])

  const empty =
    query.status || query.search ? (
      TEXT.empty.filtered
    ) : review ? (
      <EmptyState icon={InboxStackIcon} title={TEXT.empty.allTitle} description={TEXT.empty.allText} />
    ) : (
      <EmptyState
        icon={InboxStackIcon}
        title={TEXT.empty.mineTitle}
        description={TEXT.empty.mineText}
        action={
          <Button icon={PlusIcon} onClick={onNew}>
            {TEXT.newRequest}
          </Button>
        }
      />
    )

  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-2 lg:max-w-3xl">
          <Field label={TEXT.statusFilter}>
            <Select
              value={query.status ?? ''}
              onChange={(event) => params.filterStatus(REQUEST_STATUSES.find((status) => status === event.target.value))}
              options={STATUS_OPTIONS}
            />
          </Field>
          {review && (
            <Field label={TEXT.search}>
              <SearchInput
                value={searchText}
                onChange={setSearchText}
                onSearch={params.search}
                placeholder={TEXT.searchPlaceholder}
                maxLength={REQUEST_LIMITS.search}
              />
            </Field>
          )}
        </CardBody>
      </Card>
      {list.status === 'error' ? (
        <div className="space-y-2">
          <FormError message={errorMessage(list.error)} />
          <Button variant="outline" onClick={reload}>
            {TEXT.retry}
          </Button>
        </div>
      ) : (
        <DataTable
          caption={TEXT.caption[query.scope]}
          columns={columns}
          rows={page?.items ?? []}
          rowKey={(item) => item.id}
          loading={list.status === 'loading'}
          loadingLabel={TEXT.loading}
          empty={empty}
        />
      )}
      {page && page.totalPages > 0 && (
        <Pagination
          page={query.page}
          totalPages={page.totalPages}
          total={page.total}
          itemLabel={TEXT.itemLabel}
          maxPage={REQUEST_LIMITS.maxPage}
          disabled={updating}
          onPageChange={params.goToPage}
        />
      )}
    </div>
  )
}

/** `/requests`: everyone's own requests; reviewers also get the "To review" tab. */
export function RequestsPage() {
  const params = useRequestListParams()
  const create = useCreateRequest()
  const navigate = useNavigate()
  const toast = useToast()
  const [formOpen, setFormOpen] = useState(false)
  const { query, reviewer } = params

  function created({ request, message }: SavedRequest) {
    toast.success(message)
    setFormOpen(false)
    navigate(`/requests/${request.id}`)
  }

  // Keyed by tab, so a tab starts with its own search box text and no previous rows.
  const list = <RequestList key={query.scope} params={params} onNew={() => setFormOpen(true)} />

  return (
    <div className="space-y-6">
      <PageHeader
        title={TEXT.title}
        description={TEXT.description}
        icon={InboxStackIcon}
        actions={
          <Button icon={PlusIcon} onClick={() => setFormOpen(true)}>
            {TEXT.newRequest}
          </Button>
        }
      />
      {reviewer ? (
        <Tabs
          label={TEXT.tabsLabel}
          selectedIndex={SCOPES.indexOf(query.scope)}
          onChange={(index) => params.showTab(SCOPES[index] ?? 'mine')}
          // Hidden panels are unmounted, so only the open tab renders (and fetches) its list.
          tabs={SCOPES.map((scope) => ({ id: scope, label: TEXT.tabs[scope], content: list }))}
        />
      ) : (
        list
      )}
      <NewRequestDialog open={formOpen} onClose={() => setFormOpen(false)} create={create} onCreated={created} />
    </div>
  )
}
