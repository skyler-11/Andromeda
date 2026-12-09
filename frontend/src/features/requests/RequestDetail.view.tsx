import { CheckIcon, XMarkIcon } from '@heroicons/react/20/solid'
import { InboxStackIcon } from '@heroicons/react/24/outline'
import { useState, type ReactNode } from 'react'
import { useLocation, useParams } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { errorCode, errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { ErrorPage } from '@/platform/errors/ErrorPage.view'
import { Alert, Breadcrumb, Button, ButtonLink, Card, CardBody, CardHeader, PageHeader, Spinner, useConfirm, useToast } from '@/platform/ui'
import { formatDateTime } from '@/platform/ui/format'

import { DecisionDialog, type DecisionKind } from './DecisionDialog.view'
import type { RequestItem } from './requests.api'
import { isStaleRequestError, useIsReviewer, useRequest } from './requests.hook'
import { REQUESTS_ERROR_CODES, REQUESTS_TEXT } from './requests.messages'
import type { BackToList } from './Requests.view'
import { RequestStatusBadge } from './RequestStatusBadge.view'

const TEXT = REQUESTS_TEXT.detail
const LIST_PATH = '/requests'

/** The list address the user came from (same tab, filters and page), or the plain list. */
function useBackTo(): string {
  const state: unknown = useLocation().state
  const backTo = (state as Partial<BackToList> | null)?.backTo
  return typeof backTo === 'string' && backTo.startsWith(LIST_PATH) ? backTo : LIST_PATH
}

function NotFound({ backTo }: { backTo: string }) {
  return (
    <ErrorPage
      text={TEXT.notFound}
      icon={InboxStackIcon}
      actions={<ButtonLink to={backTo}>{TEXT.backToList}</ButtonLink>}
    />
  )
}

function Time({ iso }: { iso: string }) {
  return <time dateTime={iso}>{formatDateTime(iso)}</time>
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-sm text-fg-muted">{term}</dt>
      <dd className="font-medium text-fg">{children}</dd>
    </div>
  )
}

/** Who decided, when, and the note; or how the request ended without a decision. */
function Outcome({ request, own, reviewer }: { request: RequestItem; own: boolean; reviewer: boolean }) {
  if (request.status === 'pending') return <Alert tone="info">{own && reviewer ? TEXT.ownRequest : TEXT.waiting}</Alert>
  if (request.status === 'cancelled') return <p className="text-fg-muted">{TEXT.cancelledByRequester}</p>
  return (
    <div className="space-y-3">
      <p className="font-medium text-fg">
        {TEXT.decidedBy(REQUESTS_TEXT.statuses[request.status], request.decidedBy ?? '-')}
        {request.decidedAt && (
          <>
            {', '}
            <Time iso={request.decidedAt} />
          </>
        )}
      </p>
      <div>
        <p className="text-sm text-fg-muted">{TEXT.note}</p>
        <p className="break-words whitespace-pre-wrap text-fg">{request.decisionNote ?? TEXT.noNote}</p>
      </div>
    </div>
  )
}

function RequestDetail({ requestId, backTo }: { requestId: number; backTo: string }) {
  const user = useCurrentUser()
  const reviewer = useIsReviewer()
  const detail = useRequest(requestId)
  const toast = useToast()
  const confirm = useConfirm()
  const [deciding, setDeciding] = useState<DecisionKind | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const { state } = detail

  if (state.status === 'loading') {
    return (
      <div className="p-8">
        <Spinner label={TEXT.loading} />
      </div>
    )
  }
  if (state.status === 'error') {
    if (errorCode(state.error) === REQUESTS_ERROR_CODES.notFound) return <NotFound backTo={backTo} />
    return (
      <div className="space-y-2">
        <FormError message={errorMessage(state.error)} />
        <Button variant="outline" onClick={detail.reload}>
          {TEXT.retry}
        </Button>
      </div>
    )
  }

  const request = state.data
  const own = request.requester.id === user.id
  const category = REQUESTS_TEXT.categories[request.category]

  /**
   * The request changed since it was loaded ("not pending", "not found", "own decision"): the hook
   * already reloads it, so say why the action did not happen. Other failures keep the dialog open.
   */
  function failed(error: unknown): { close: boolean } {
    const code = errorCode(error)
    if (code === REQUESTS_ERROR_CODES.notPending) toast.info(errorMessage(error))
    else toast.error(errorMessage(error))
    return { close: isStaleRequestError(error) }
  }

  async function cancel() {
    const confirmed = await confirm({
      title: REQUESTS_TEXT.cancel.title,
      message: REQUESTS_TEXT.cancel.message(request.title),
      confirmLabel: REQUESTS_TEXT.cancel.confirm,
      cancelLabel: REQUESTS_TEXT.cancel.keep,
      tone: 'danger',
    })
    if (!confirmed) return
    setCancelling(true)
    try {
      toast.success((await detail.cancel()).message)
    } catch (caught) {
      failed(caught)
    } finally {
      setCancelling(false)
    }
  }

  const decide = async (note: string | null) => {
    const result = deciding === 'reject' ? await detail.reject(note ?? '') : await detail.approve(note)
    return result.message
  }

  const actions = (request.canCancel || request.canDecide) && (
    <>
      {request.canDecide && (
        <>
          <Button icon={CheckIcon} onClick={() => setDeciding('approve')}>
            {REQUESTS_TEXT.decide.approve}
          </Button>
          <Button variant="danger" icon={XMarkIcon} onClick={() => setDeciding('reject')}>
            {REQUESTS_TEXT.decide.reject}
          </Button>
        </>
      )}
      {request.canCancel && (
        <Button variant="outline" loading={cancelling} onClick={() => void cancel()}>
          {REQUESTS_TEXT.cancel.button}
        </Button>
      )}
    </>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Breadcrumb items={[{ label: REQUESTS_TEXT.title, to: backTo }, { label: TEXT.breadcrumb(request.id) }]} />}
        title={<span className="break-words">{request.title}</span>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <RequestStatusBadge status={request.status} />
            <span>{TEXT.subtitle(request.id, category)}</span>
          </span>
        }
        actions={actions}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title={TEXT.details} />
            <CardBody>
              <p className="break-words whitespace-pre-wrap text-fg">{request.details || TEXT.noDetails}</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={TEXT.decision} />
            <CardBody>
              <Outcome request={request} own={own} reviewer={reviewer} />
            </CardBody>
          </Card>
        </div>
        <Card>
          <CardHeader title={TEXT.summary} />
          <CardBody>
            <dl className="space-y-4">
              <Fact term={TEXT.requester}>
                {request.requester.displayName} <span className="font-normal text-fg-muted">({request.requester.username})</span>
              </Fact>
              <Fact term={TEXT.category}>{category}</Fact>
              <Fact term={TEXT.submitted}>
                <Time iso={request.createdAt} />
              </Fact>
              <Fact term={TEXT.updated}>
                <Time iso={request.updatedAt} />
              </Fact>
            </dl>
          </CardBody>
        </Card>
      </div>
      {deciding && (
        <DecisionDialog
          key={deciding}
          kind={deciding}
          request={request}
          decide={decide}
          onClose={() => setDeciding(null)}
          onFailed={failed}
          onDone={(message) => {
            toast.success(message)
            setDeciding(null)
          }}
        />
      )}
    </div>
  )
}

/** `/requests/:requestId`. An id that cannot exist gets the same not-found page as a hidden one. */
export function RequestDetailPage() {
  const { requestId } = useParams()
  const backTo = useBackTo()
  const id = Number(requestId)
  if (!Number.isSafeInteger(id) || id < 1) return <NotFound backTo={backTo} />
  // Keyed, so moving to another request starts clean (no open dialog from the previous one).
  return <RequestDetail key={id} requestId={id} backTo={backTo} />
}
