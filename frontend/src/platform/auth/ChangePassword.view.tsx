import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { SESSIONS_TEXT } from '@/platform/sessions/sessions.messages'
import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { Alert, Button, Card, CardBody, CardFooter, CardHeader, cardClasses, cn, Field, Input, PageHeader } from '@/platform/ui'

import { useAuth } from './auth.hook'
import { CHANGE_PASSWORD_TEXT as TEXT, SET_PASSWORD_TEXT } from './auth.messages'
import { AuthHeading, AuthLayout } from './AuthLayout.view'
import { failureOf, type Failure } from './form'
import { FormError } from './form.view'
import { PasswordTips } from './PasswordTips.view'

const FIELDS = [
  { name: 'currentPassword', label: TEXT.current, autoComplete: 'current-password', hint: undefined },
  { name: 'newPassword', label: TEXT.newPassword, autoComplete: 'new-password', hint: SET_PASSWORD_TEXT.newPasswordHint },
  { name: 'confirmPassword', label: TEXT.repeat, autoComplete: 'new-password', hint: undefined },
] as const

function useChangePassword() {
  const { changePassword } = useAuth()
  const [failure, setFailure] = useState<Failure>()
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setFailure(undefined)
    setDone(false)
    if (form.get('newPassword') !== form.get('confirmPassword')) {
      setFailure({ message: TEXT.mismatch })
      return
    }
    setPending(true)
    try {
      await changePassword(String(form.get('currentPassword')), String(form.get('newPassword')))
      formElement.reset()
      setDone(true)
    } catch (caught) {
      setFailure(failureOf(caught))
    } finally {
      setPending(false)
    }
  }

  return { failure, done, pending, submit }
}

function PasswordFields({ failure, done }: { failure?: Failure; done: boolean }) {
  return (
    <div className="space-y-4">
      <FormError failure={failure} />
      {done && (
        <Alert tone="success" role="status">
          {TEXT.done}
        </Alert>
      )}
      {FIELDS.map((field) => (
        <Field key={field.name} label={field.label} id={field.name} hint={field.hint}>
          <Input name={field.name} type="password" autoComplete={field.autoComplete} required />
        </Field>
      ))}
    </div>
  )
}

/** `forced` renders the standalone page shown while the server requires a password change. */
export function ChangePasswordPage({ forced = false, appName }: { forced?: boolean; appName?: string }) {
  useDocumentTitle(TEXT.title)
  const { signOut } = useAuth()
  const { failure, done, pending, submit } = useChangePassword()
  const submitButton = (
    <Button type="submit" loading={pending} fullWidth={forced} size={forced ? 'lg' : 'md'}>
      {pending ? TEXT.submitting : TEXT.submit}
    </Button>
  )

  if (forced) {
    return (
      <AuthLayout appName={appName} aside={<PasswordTips change />}>
        <AuthHeading title={TEXT.title} help={TEXT.forcedDescription} />
        <form onSubmit={submit} className="space-y-5">
          <PasswordFields failure={failure} done={done} />
          {submitButton}
          <Button variant="ghost" fullWidth onClick={() => void signOut()}>
            {TEXT.signOut}
          </Button>
        </form>
      </AuthLayout>
    )
  }

  // A readable form column with the rules and tips beside it on wide screens (under it on small ones).
  return (
    <div className="space-y-section">
      <PageHeader title={TEXT.title} description={TEXT.description} />
      <div className="grid items-start gap-section lg:grid-cols-[minmax(0,45rem)_minmax(18rem,26rem)]">
        <Card>
          <form onSubmit={submit}>
            <CardHeader title={TEXT.cardTitle} description={TEXT.cardDescription} />
            <CardBody>
              <PasswordFields failure={failure} done={done} />
            </CardBody>
            <CardFooter>{submitButton}</CardFooter>
          </form>
        </Card>
        <div className={cn(cardClasses(), 'p-card')}>
          <PasswordTips
            change
            footer={
              <p className="border-t border-border pt-4 text-sm text-fg-muted">
                {SESSIONS_TEXT.reviewHint}{' '}
                <Link to="/account/sessions" className="font-medium text-accent underline-offset-2 hover:underline">
                  {SESSIONS_TEXT.menuItem}
                </Link>
              </p>
            }
          />
        </div>
      </div>
    </div>
  )
}
