import { ArchiveBoxArrowDownIcon } from '@heroicons/react/20/solid'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { errorMessage } from '@/platform/auth/form'
import { Alert, Badge, Button, Card, CardBody, CardHeader, CopyButton, DataTable, useToast, type Column, type Tint } from '@/platform/ui'

import { RemoteSection } from './RemoteSection.view'
import { createBackup, fetchBackups, type BackupItem } from './system.api'
import { formatBytes } from './system.format'
import { BACKUPS_KEY, SYSTEM_STATUS_KEY, useRemote } from './system.hook'
import { SYSTEM_TEXT } from './system.messages'

const TEXT = SYSTEM_TEXT.backups

const KIND_TINTS: Record<BackupItem['kind'], Tint> = { auto: 'neutral', manual: 'info', 'pre-restore': 'warning', deploy: 'secondary' }

const COLUMNS: Column<BackupItem>[] = [
  { key: 'name', header: TEXT.columns.name, rowHeader: true, cell: (item) => <code className="block min-w-56 text-sm break-all">{item.name}</code> },
  { key: 'kind', header: TEXT.columns.kind, cell: (item) => <Badge tone={KIND_TINTS[item.kind]}>{TEXT.kinds[item.kind]}</Badge> },
  { key: 'created', header: TEXT.columns.created, className: 'whitespace-nowrap', cell: (item) => new Date(item.createdAt).toLocaleString() },
  { key: 'size', header: TEXT.columns.size, className: 'text-right tabular-nums whitespace-nowrap', cell: (item) => formatBytes(item.sizeBytes) },
]

function RestoreHelp() {
  return (
    <Card>
      <CardHeader title={TEXT.restoreTitle} />
      <CardBody className="space-y-4">
        <Alert tone="warning">{TEXT.restoreWarning}</Alert>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-fg">
          {TEXT.restoreSteps.map((step, index) => (
            <li key={step}>
              {step}
              {index === 1 && (
                <div className="mt-2 flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2">
                  <code className="flex-1 text-sm break-all">{TEXT.restoreCommand}</code>
                  <CopyButton value={TEXT.restoreCommand} label={TEXT.copyCommand} tooltipAlign="end" />
                </div>
              )}
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  )
}

export function BackupsTab() {
  const remote = useRemote(BACKUPS_KEY, fetchBackups)
  const toast = useToast()
  const queryClient = useQueryClient()
  const backup = useMutation({
    mutationFn: createBackup,
    // The list and the overview's "latest backup" both change.
    onSuccess: () => Promise.all([BACKUPS_KEY, SYSTEM_STATUS_KEY].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  })
  const available = remote.state.status === 'ready' && remote.state.data.available

  async function backUpNow() {
    try {
      toast.success((await backup.mutateAsync()).message)
    } catch (caught) {
      toast.error(errorMessage(caught))
    }
  }

  return (
    <RemoteSection
      remote={remote}
      actions={
        available && (
          <Button size="sm" icon={ArchiveBoxArrowDownIcon} loading={backup.isPending} onClick={() => void backUpNow()}>
            {TEXT.backUpNow}
          </Button>
        )
      }
    >
      {(data) =>
        data.available ? (
          <div className="space-y-5">
            <p className="text-sm text-fg-muted">{TEXT.policy(data.intervalHours, data.keep)}</p>
            <DataTable caption={TEXT.caption} columns={COLUMNS} rows={data.items} rowKey={(item) => item.name} empty={TEXT.empty} />
            <RestoreHelp />
          </div>
        ) : (
          <Alert tone="info" title={TEXT.unavailableTitle}>
            {TEXT.unavailable}
          </Alert>
        )
      }
    </RemoteSection>
  )
}
