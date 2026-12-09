import { ArrowRightStartOnRectangleIcon } from '@heroicons/react/20/solid'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { errorCode, toastFailure } from '@/platform/auth/form'
import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { Button, PageHeader, useConfirm, useToast } from '@/platform/ui'
import { relativeTime } from '@/platform/ui/format'

import { listMySessions, revokeMyOtherSessions, revokeMySession, type SessionInfo } from './sessions.api'
import { SESSIONS_KEY, useSessionList } from './sessions.hook'
import { SESSION_ERROR_CODES, SESSIONS_TEXT as TEXT } from './sessions.messages'
import { SessionList } from './SessionList.view'
import { describeUserAgent } from './userAgent'

const STALE_CODES: readonly (string | undefined)[] = [SESSION_ERROR_CODES.current, SESSION_ERROR_CODES.notFound]

/** `/account/sessions`: the signed-in user's own sessions, with sign-out for the others. */
export function DevicesPage() {
  useDocumentTitle(TEXT.title)
  const list = useSessionList(['mine'], listMySessions)
  const toast = useToast()
  const confirm = useConfirm()
  const [pending, setPending] = useState<string | null>(null)
  const queryClient = useQueryClient()
  // Settled either way: a stale-list error is answered by showing the current list.
  const onSettled = () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY })
  const revokeOne = useMutation({ mutationFn: revokeMySession, onSettled })
  const revokeOthers = useMutation({ mutationFn: revokeMyOtherSessions, onSettled })
  const others = list.state.status === 'ready' ? list.state.data.filter((session) => !session.current) : []

  async function run(key: string, action: () => Promise<string>) {
    setPending(key)
    try {
      toast.success(await action())
    } catch (caught) {
      // The list was out of date (session already ended, or it is this one): show the truth.
      if (STALE_CODES.includes(errorCode(caught))) toast.info(TEXT.listChanged)
      else toastFailure(toast, caught)
    } finally {
      setPending(null)
    }
  }

  async function signOutOthers() {
    const confirmed = await confirm({
      title: TEXT.confirmOthersTitle,
      message: TEXT.confirmOthersMessage,
      confirmLabel: TEXT.signOutOthers,
      tone: 'danger',
    })
    if (confirmed) await run('others', async () => (await revokeOthers.mutateAsync()).message)
  }

  const signOutButton = (session: SessionInfo) =>
    !session.current && (
      <Button
        variant="outline"
        size="sm"
        icon={ArrowRightStartOnRectangleIcon}
        aria-label={TEXT.signOutLabel(describeUserAgent(session.userAgent), relativeTime(session.lastUsedAt))}
        loading={pending === session.id}
        disabled={pending !== null}
        onClick={() => void run(session.id, () => revokeOne.mutateAsync(session.id))}
      >
        {TEXT.signOut}
      </Button>
    )

  return (
    <div className="space-y-section">
      <PageHeader
        title={TEXT.title}
        description={TEXT.description}
        actions={
          <Button
            variant="danger"
            icon={ArrowRightStartOnRectangleIcon}
            disabled={others.length === 0 || pending !== null}
            loading={pending === 'others'}
            onClick={() => void signOutOthers()}
          >
            {TEXT.signOutOthers}
          </Button>
        }
      />
      <SessionList list={list} label={TEXT.caption} empty={TEXT.empty} action={signOutButton} />
    </div>
  )
}
