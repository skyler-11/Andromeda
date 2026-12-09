import { useEffect, useRef, useState, type FormEvent } from 'react'

import { ApiError } from '@/platform/api/client'
import { errorCode, errorMessage } from '@/platform/auth/form'
import { Button, Field, Modal, Textarea } from '@/platform/ui'

import { REQUEST_LIMITS, type RequestItem } from './requests.api'
import { REQUESTS_ERROR_CODES, REQUESTS_TEXT } from './requests.messages'

const TEXT = REQUESTS_TEXT.decide
const FORM_ID = 'request-decision'

export type DecisionKind = 'approve' | 'reject'

type Props = {
  kind: DecisionKind
  request: RequestItem
  /** Resolves with the server's message; rejects with the API error. */
  decide: (note: string | null) => Promise<string>
  onClose: () => void
  /** For errors that do not belong on the note field; the dialog closes when `close` is true. */
  onFailed: (error: unknown) => { close: boolean }
  onDone: (message: string) => void
}

/** Problems with the note itself are shown on the field; the server's text is written for users. */
function noteError(error: unknown): string | undefined {
  const code = errorCode(error)
  if (code === REQUESTS_ERROR_CODES.noteRequired) return errorMessage(error)
  if (code === REQUESTS_ERROR_CODES.validation && error instanceof ApiError) {
    const onNote = error.envelope?.error.details?.some((detail) => detail.loc.at(-1) === 'note')
    return onNote ? REQUESTS_TEXT.form.invalid : undefined
  }
  return undefined
}

/** Approve with an optional note, or reject with a required reason. */
export function DecisionDialog({ kind, request, decide, onClose, onFailed, onDone }: Props) {
  const [note, setNote] = useState('')
  // An object, so the same message shown twice still moves focus back to the note.
  const [fieldError, setFieldError] = useState<{ text: string }>()
  const [pending, setPending] = useState(false)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const rejecting = kind === 'reject'

  // After the field is enabled again and marked invalid, so focus lands on the explained problem.
  useEffect(() => {
    if (fieldError) noteRef.current?.focus()
  }, [fieldError])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = note.trim()
    if (rejecting && !trimmed) {
      setFieldError({ text: TEXT.noteRequired })
      return
    }
    setFieldError(undefined)
    setPending(true)
    try {
      onDone(await decide(trimmed || null))
    } catch (caught) {
      const inline = noteError(caught)
      if (inline) setFieldError({ text: inline })
      else if (onFailed(caught).close) onClose()
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      open
      onClose={pending ? () => undefined : onClose}
      title={rejecting ? TEXT.rejectTitle : TEXT.approveTitle}
      description={TEXT.summary(request.title, request.requester.displayName)}
      initialFocus={noteRef}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {TEXT.cancel}
          </Button>
          <Button type="submit" form={FORM_ID} variant={rejecting ? 'danger' : 'primary'} loading={pending}>
            {pending ? (rejecting ? TEXT.rejecting : TEXT.approving) : rejecting ? TEXT.reject : TEXT.approve}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit} noValidate>
        <Field label={rejecting ? TEXT.rejectNote : TEXT.approveNote} error={fieldError?.text} required={rejecting}>
          <Textarea
            ref={noteRef}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={REQUEST_LIMITS.note}
            disabled={pending}
          />
        </Field>
      </form>
    </Modal>
  )
}
