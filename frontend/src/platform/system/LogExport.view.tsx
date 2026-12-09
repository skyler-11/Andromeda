import { ArrowDownTrayIcon } from '@heroicons/react/20/solid'
import { useState, type FormEvent } from 'react'

import { downloadFile } from '@/platform/api/download'
import { Button, Field, Input, Modal, Select } from '@/platform/ui'
import { localDateTimeToIso } from '@/platform/ui/format'

import { LOG_LEVELS } from './logs.format'
import { LOG_TOOLS_TEXT } from './monitoring.messages'
import { logExportUrl, type LogExportFormat, type LogLevel } from './system.api'
import { SYSTEM_TEXT } from './system.messages'

const TEXT = LOG_TOOLS_TEXT.export
const LEVEL_OPTIONS = LOG_LEVELS.map((level) => ({ value: level, label: SYSTEM_TEXT.logs.levels[level] }))
const FORMAT_OPTIONS = (Object.keys(TEXT.formats) as LogExportFormat[]).map((format) => ({ value: format, label: TEXT.formats[format] }))

/**
 * "Export" on the Logs tab: a time range in the user's local time (sent as UTC), a minimum level
 * and a format, downloaded as a file through a plain link with the session cookie.
 */
export function LogExportDialog({ open, onClose, initialLevel }: { open: boolean; onClose: () => void; initialLevel: LogLevel }) {
  const [since, setSince] = useState('')
  const [until, setUntil] = useState('')
  const [level, setLevel] = useState<LogLevel>(initialLevel)
  const [format, setFormat] = useState<LogExportFormat>('csv')
  const [busy, setBusy] = useState(false)
  const sinceIso = localDateTimeToIso(since)
  const untilIso = localDateTimeToIso(until)
  // The server answers 400 INVALID_RANGE; a download link would save that error as a file.
  const invalid = sinceIso !== undefined && untilIso !== undefined && sinceIso >= untilIso

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (invalid) return
    setBusy(true)
    try {
      await downloadFile(logExportUrl({ since: sinceIso, until: untilIso, level, format }))
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={TEXT.title}
      description={TEXT.description}
      onSubmit={(event) => void submit(event)}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {TEXT.cancel}
          </Button>
          <Button type="submit" icon={ArrowDownTrayIcon} loading={busy} disabled={invalid}>
            {TEXT.download}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={TEXT.since} hint={TEXT.timeHint}>
          <Input type="datetime-local" value={since} onChange={(event) => setSince(event.target.value)} />
        </Field>
        <Field label={TEXT.until} error={invalid ? TEXT.invalidRange : undefined}>
          <Input type="datetime-local" value={until} onChange={(event) => setUntil(event.target.value)} />
        </Field>
        <Field label={TEXT.level}>
          <Select value={level} options={LEVEL_OPTIONS} onChange={(event) => setLevel(event.target.value as LogLevel)} />
        </Field>
        <Field label={TEXT.format}>
          <Select value={format} options={FORMAT_OPTIONS} onChange={(event) => setFormat(event.target.value as LogExportFormat)} />
        </Field>
      </div>
    </Modal>
  )
}
