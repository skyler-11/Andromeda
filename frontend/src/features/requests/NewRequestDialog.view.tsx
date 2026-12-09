import { useEffect, useRef, useState, type FormEvent } from 'react'

import { ApiError } from '@/platform/api/client'
import { errorMessage } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { Button, Field, Input, Modal, Select, Textarea } from '@/platform/ui'

import { REQUEST_CATEGORIES, REQUEST_LIMITS, type NewRequest, type RequestCategory, type SavedRequest } from './requests.api'
import { REQUESTS_ERROR_CODES, REQUESTS_TEXT } from './requests.messages'

const TEXT = REQUESTS_TEXT.form
const FORM_ID = 'new-request'

type Draft = { title: string; category: RequestCategory | ''; details: string }
type Errors = Partial<Record<keyof Draft, string>>

const EMPTY_DRAFT: Draft = { title: '', category: '', details: '' }

const CATEGORY_OPTIONS = [
  { value: '', label: TEXT.chooseCategory, disabled: true },
  ...REQUEST_CATEGORIES.map((category) => ({ value: category, label: REQUESTS_TEXT.categories[category] })),
]

function validate(draft: Draft): Errors {
  const errors: Errors = {}
  if (!draft.title.trim()) errors.title = TEXT.titleRequired
  if (!draft.category) errors.category = TEXT.categoryRequired
  return errors
}

/** Fields the server's 422 names in `details[].loc`, e.g. `["body", "title"]`. */
function serverFieldErrors(error: unknown): Errors | undefined {
  if (!(error instanceof ApiError) || error.errorCode !== REQUESTS_ERROR_CODES.validation) return undefined
  const errors: Errors = {}
  for (const detail of error.envelope?.error.details ?? []) {
    const field = detail.loc.at(-1)
    if (field === 'title' || field === 'category' || field === 'details') errors[field] = TEXT.invalid
  }
  return Object.keys(errors).length > 0 ? errors : undefined
}

type Props = {
  open: boolean
  onClose: () => void
  create: (body: NewRequest) => Promise<SavedRequest>
  onCreated: (saved: SavedRequest) => void
}

/**
 * Rendered even while closed, so a draft survives closing the dialog by mistake; it is cleared
 * once the request is submitted.
 */
export function NewRequestDialog({ open, onClose, create, onCreated }: Props) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string>()
  const [pending, setPending] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const edit = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }))

  // Once the fields are enabled and marked, land keyboard and screen-reader users on the first problem.
  useEffect(() => {
    if (Object.keys(errors).length > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(undefined)
    const invalid = validate(draft)
    // `!draft.category` is already in `invalid`; repeating it narrows the type for the body below.
    if (Object.keys(invalid).length > 0 || !draft.category) {
      setErrors(invalid)
      return
    }
    setErrors({})
    setPending(true)
    try {
      const result = await create({ title: draft.title.trim(), category: draft.category, details: draft.details.trim() })
      setDraft(EMPTY_DRAFT)
      onCreated(result)
    } catch (caught) {
      const inline = serverFieldErrors(caught)
      if (inline) setErrors(inline)
      else setFormError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={pending ? () => undefined : onClose}
      title={TEXT.title}
      description={TEXT.description}
      initialFocus={titleRef}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {TEXT.cancel}
          </Button>
          <Button type="submit" form={FORM_ID} loading={pending}>
            {pending ? TEXT.submitting : TEXT.submit}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} ref={formRef} onSubmit={submit} noValidate className="space-y-4">
        <FormError message={formError} />
        <Field label={TEXT.titleLabel} error={errors.title} required>
          <Input
            ref={titleRef}
            value={draft.title}
            onChange={(event) => edit({ title: event.target.value })}
            maxLength={REQUEST_LIMITS.title}
            disabled={pending}
          />
        </Field>
        <Field label={TEXT.category} error={errors.category} required>
          <Select
            value={draft.category}
            onChange={(event) => edit({ category: REQUEST_CATEGORIES.find((category) => category === event.target.value) ?? '' })}
            options={CATEGORY_OPTIONS}
            disabled={pending}
          />
        </Field>
        <Field label={TEXT.details} hint={TEXT.detailsHint} error={errors.details}>
          <Textarea
            value={draft.details}
            onChange={(event) => edit({ details: event.target.value })}
            maxLength={REQUEST_LIMITS.details}
            rows={5}
            disabled={pending}
          />
        </Field>
      </form>
    </Modal>
  )
}
