import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { toastFailure } from '@/platform/auth/form'
import { useMaintenance } from '@/platform/maintenance/maintenance.hook'
import { Badge, Button, Card, CardBody, CardHeader, Field, Switch, Textarea, useConfirm, useToast } from '@/platform/ui'

import { setMaintenance, type MaintenanceAdminInfo } from './system.api'
import { SYSTEM_STATUS_KEY } from './system.hook'
import { SYSTEM_TEXT } from './system.messages'

const TEXT = SYSTEM_TEXT.maintenance
const MAX_MESSAGE = 500

/** Switch plus user-facing message; turning it on asks first because it locks users out. */
export function MaintenancePanel({ initial }: { initial: MaintenanceAdminInfo }) {
  const maintenance = useMaintenance()
  const toast = useToast()
  const confirm = useConfirm()
  const [state, setState] = useState(initial)
  const [message, setMessage] = useState(initial.message ?? '')
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({ enabled, text }: { enabled: boolean; text: string | null }) => setMaintenance(enabled, text),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SYSTEM_STATUS_KEY }),
  })
  const pending = mutation.isPending

  async function save(enabled: boolean) {
    if (enabled && !state.enabled) {
      const confirmed = await confirm({ title: TEXT.confirmTitle, message: TEXT.confirmMessage, confirmLabel: TEXT.confirmLabel, tone: 'danger' })
      if (!confirmed) return
    }
    try {
      const result = await mutation.mutateAsync({ enabled, text: message.trim() || null })
      setState(result.data)
      // The shell banner and anything else reading maintenance state update at once.
      maintenance.set({ enabled: result.data.enabled, message: result.data.message, since: result.data.since })
      toast.success(result.message)
    } catch (caught) {
      toastFailure(toast, caught)
    }
  }

  const since = state.since ? new Date(state.since).toLocaleString() : null
  return (
    <Card>
      <CardHeader
        title={TEXT.title}
        description={TEXT.description}
        actions={<Badge tone={state.enabled ? 'warning' : 'neutral'}>{state.enabled ? TEXT.on : TEXT.off}</Badge>}
      />
      <CardBody className="space-y-4">
        <Switch
          checked={state.enabled}
          onChange={(enabled) => void save(enabled)}
          disabled={pending}
          label={TEXT.switchLabel}
          description={TEXT.changed(state.changedBy, since)}
        />
        <Field label={TEXT.messageLabel} hint={TEXT.messageHint}>
          <Textarea
            rows={3}
            maxLength={MAX_MESSAGE}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            disabled={pending}
          />
        </Field>
        {!state.enabled && <p className="text-sm text-fg-muted">{TEXT.draftHint}</p>}
        {state.enabled && (
          <Button variant="outline" size="sm" loading={pending} onClick={() => void save(true)}>
            {TEXT.saveMessage}
          </Button>
        )}
      </CardBody>
    </Card>
  )
}
