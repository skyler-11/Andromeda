import { useState, type FormEvent } from 'react'

import { ApiError } from '@/platform/api/client'
import { errorMessage } from '@/platform/auth/form'
import { Button, Field, Input, Modal, useToast } from '@/platform/ui'

import { EMAIL_ERROR_CODES, EMAIL_TEXT } from './email.messages'

type Props = {
  open: boolean
  defaultAddress: string
  onClose: () => void
  send: (to: string) => Promise<void>
}

const FORM_ID = 'send-test-email'

/** Address problems are shown on the field; anything else as an error toast, keeping the dialog open. */
function addressError(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined
  if (error.errorCode === EMAIL_ERROR_CODES.validation) return EMAIL_TEXT.test.invalidAddress
  if (error.errorCode === EMAIL_ERROR_CODES.invalidMessage) return error.message
  return undefined
}

export function SendTestEmail({ open, defaultAddress, onClose, send }: Props) {
  const toast = useToast()
  const [address, setAddress] = useState(defaultAddress)
  const [fieldError, setFieldError] = useState<string>()
  const [pending, setPending] = useState(false)
  const text = EMAIL_TEXT.test

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const to = address.trim()
    setFieldError(undefined)
    setPending(true)
    try {
      await send(to)
      toast.success(text.queued(to))
      onClose()
    } catch (caught) {
      const inline = addressError(caught)
      if (inline) setFieldError(inline)
      else toast.error(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={pending ? () => undefined : onClose}
      title={text.title}
      description={text.description}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {text.cancel}
          </Button>
          <Button type="submit" form={FORM_ID} loading={pending}>
            {pending ? text.sending : text.send}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit} noValidate>
        <Field label={text.address} error={fieldError} required>
          <Input
            type="email"
            autoComplete="email"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            maxLength={320}
            disabled={pending}
          />
        </Field>
      </form>
    </Modal>
  )
}
