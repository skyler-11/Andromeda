import { ArrowRightStartOnRectangleIcon } from '@heroicons/react/20/solid'
import { ComputerDesktopIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'

import { errorCode, errorMessage } from '@/platform/auth/form'
import { Button, PageHeader, useConfirm, useToast } from '@/platform/ui'
import { relativeTime } from '@/platform/ui/format'

import { listMySessions, revokeMyOtherSessions, revokeMySession, type SessionInfo } from './sessions.api'
import { useSessionList } from './sessions.hook'
import { SESSION_ERROR_CODES, SESSIONS_TEXT as TEXT } from './sessions.messages'
import { SessionList } from './SessionList.view'
import { describeUserAgent } from './userAgent'

const STALE_CODES: readonly (string | undefined)[] = [SESSION_ERROR_CODES.current, SESSION_ERROR_CODES.notFound]

/** `/account/sessions`: the signed-in user's own sessions, with sign-out for the others. */
export function DevicesPage() {
  const list = useSessionList(listMySessions)
  const toast = useToast()
  const confirm = useConfirm()
  const [pending, setPending] = useState<string | null>(null)
  const others = list.state.status === 'ready' ? list.state.sessions.filter((session) => !session.current) : []

  async function run(key: string, action: () => Promise<string>) {
    setPending(key)
    try {
      toast.success(await action())
    } catch (caught) {
      // The list was out of date (session already ended, or it is this one): show the truth.
      if (STALE_CODES.includes(errorCode(caught))) toast.info(TEXT.listChanged)
      else toast.error(errorMessage(caught))
    } finally {
      setPending(null)
      list.reload()
    }
  }

  async function signOutOthers() {
    const confirmed = await confirm({
      title: TEXT.confirmOthersTitle,
      message: TEXT.confirmOthersMessage,
      confirmLabel: TEXT.signOutOthers,
      tone: 'danger',
    })
    if (confirmed) await run('others', async () => (await revokeMyOtherSessions()).message)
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
        onClick={() => void run(session.id, () => revokeMySession(session.id))}
      >
        {TEXT.signOut}
      </Button>
    )

  return (
    <div className="space-y-6">
      <PageHeader
        title={TEXT.title}
        description={TEXT.description}
        icon={ComputerDesktopIcon}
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
