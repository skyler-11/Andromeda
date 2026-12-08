import { ArrowRightStartOnRectangleIcon } from '@heroicons/react/20/solid'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

import { errorMessage } from '@/platform/auth/form'
import { listUserSessions, revokeUserSessions } from '@/platform/sessions/sessions.api'
import { SESSIONS_KEY, useSessionList } from '@/platform/sessions/sessions.hook'
import { SESSIONS_TEXT as TEXT } from '@/platform/sessions/sessions.messages'
import { SessionList } from '@/platform/sessions/SessionList.view'
import { Button, Modal, useConfirm, useToast } from '@/platform/ui'

import type { ManagedUser } from './users.api'

type Props = { user: ManagedUser; onClose: () => void }

function UserSessions({ user, onClose }: Props) {
  const load = useCallback((signal: AbortSignal) => listUserSessions(user.id, signal), [user.id])
  const list = useSessionList(['user', user.id], load)
  const toast = useToast()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const revoke = useMutation({
    mutationFn: () => revokeUserSessions(user.id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
  })
  const count = list.state.status === 'ready' ? list.state.data.length : 0

  async function signOutEverywhere() {
    const confirmed = await confirm({
      title: TEXT.confirmUserTitle(user.username),
      message: TEXT.confirmUserMessage,
      confirmLabel: TEXT.signOutEverywhere,
      tone: 'danger',
    })
    if (!confirmed) return
    try {
      toast.success((await revoke.mutateAsync()).message)
    } catch (caught) {
      toast.error(errorMessage(caught))
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={TEXT.userTitle(user.username)}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {TEXT.close}
          </Button>
          <Button
            variant="danger"
            icon={ArrowRightStartOnRectangleIcon}
            disabled={count === 0}
            loading={revoke.isPending}
            onClick={() => void signOutEverywhere()}
          >
            {TEXT.signOutEverywhere}
          </Button>
        </>
      }
    >
      <SessionList list={list} label={TEXT.userTitle(user.username)} empty={TEXT.userEmpty(user.username)} />
    </Modal>
  )
}

/** An administrator's view of one user's sessions, with "Sign out everywhere". */
export function UserSessionsDialog({ user, onClose }: { user: ManagedUser | null; onClose: () => void }) {
  // Mounted only while open, so the list loads fresh each time.
  return user ? <UserSessions key={user.id} user={user} onClose={onClose} /> : null
}
