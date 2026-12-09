import { CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { LockClosedIcon } from '@heroicons/react/20/solid'
import { useState, type FormEvent, type ReactNode } from 'react'

import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { Button, ButtonLink, Field, IconTile, Input, Spinner, type Tint } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import { AuthHeading, AuthLayout } from './AuthLayout.view'
import type { PasswordLinkAccount } from './auth.api'
import { PASSWORD_LINK_ERROR_CODES, PASSWORD_MIN_LENGTH, SET_PASSWORD_TEXT as TEXT } from './auth.messages'
import { errorCode, errorMessage, failureOf, type Failure } from './form'
import { FormError } from './form.view'
import { usePasswordLink } from './passwordLink.hook'
import { PasswordTips } from './PasswordTips.view'

type FieldErrors = { password?: string; repeat?: string }

type OutcomeProps = { icon: IconComponent; tint: Tint; title: string; message: string; role: 'alert' | 'status'; action?: ReactNode }

/** End states (invalid link, password set): the page's heading, an explanation and the next step. */
function Outcome({ icon, tint, title, message, role, action }: OutcomeProps) {
  return (
    <div role={role} className="flex flex-col items-center gap-3 text-center">
      <IconTile icon={icon} tint={tint} size="lg" />
      <h1 className="text-title text-fg">{title}</h1>
      <p className="text-fg-muted">{message}</p>
      {action && <div className="mt-3 w-full">{action}</div>}
    </div>
  )
}

function SetPasswordForm({ account, complete }: { account: PasswordLinkAccount; complete: (password: string) => Promise<void> }) {
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<Failure>()
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('newPassword'))
    setFailure(undefined)
    if (password.length < PASSWORD_MIN_LENGTH) return setErrors({ password: TEXT.tooShort })
    if (password !== form.get('repeatPassword')) return setErrors({ repeat: TEXT.mismatch })
    setErrors({})
    setPending(true)
    try {
      await complete(password)
    } catch (caught) {
      if (errorCode(caught) === PASSWORD_LINK_ERROR_CODES.policy) setErrors({ password: errorMessage(caught) })
      else setFailure(failureOf(caught))
      setPending(false)
    }
  }

  return (
    <>
      <AuthHeading title={TEXT.title} help={TEXT.forAccount(account.displayName, account.username)} />
      <form onSubmit={submit} noValidate className="space-y-5">
        {/* Lets password managers file the new password under the right account. */}
        <input type="text" name="username" autoComplete="username" value={account.username} readOnly hidden />
        <FormError failure={failure} />
        <Field label={TEXT.newPassword} id="new-password" hint={TEXT.newPasswordHint} error={errors.password} required>
          <Input name="newPassword" type="password" icon={LockClosedIcon} autoComplete="new-password" maxLength={1024} autoFocus className="min-h-10" />
        </Field>
        <Field label={TEXT.repeat} id="repeat-password" error={errors.repeat} required>
          <Input name="repeatPassword" type="password" icon={LockClosedIcon} autoComplete="new-password" maxLength={1024} className="min-h-10" />
        </Field>
        <Button type="submit" size="lg" fullWidth loading={pending} className="mt-2">
          {pending ? TEXT.submitting : TEXT.submit}
        </Button>
      </form>
    </>
  )
}

/**
 * Public page reached from an emailed one-time link (`/set-password#token=...`). It works signed
 * in or out and never redirects: the link, not the session, decides which account it is for.
 */
export function SetPasswordPage({ appName }: { appName: string }) {
  useDocumentTitle(TEXT.pageTitle)
  const { state, retry, complete } = usePasswordLink()
  return (
    <AuthLayout appName={appName} aside={state.status === 'ready' ? <PasswordTips /> : undefined}>
      {state.status === 'checking' && (
        <p role="status" className="flex items-center justify-center gap-3 py-4 text-fg-muted">
          <Spinner label={null} />
          {TEXT.checking}
        </p>
      )}
      {state.status === 'invalid' && (
        <Outcome role="alert" icon={ExclamationTriangleIcon} tint="warning" title={TEXT.invalidTitle} message={TEXT.invalidMessage} />
      )}
      {state.status === 'error' && (
        <div className="space-y-4">
          <FormError error={state.error} />
          <Button variant="outline" fullWidth onClick={retry}>
            {TEXT.retry}
          </Button>
        </div>
      )}
      {state.status === 'ready' && <SetPasswordForm account={state.account} complete={complete} />}
      {state.status === 'done' && (
        <Outcome
          role="status"
          icon={CheckCircleIcon}
          tint="success"
          title={TEXT.doneTitle}
          message={state.message}
          action={
            <ButtonLink to="/login" size="lg" fullWidth>
              {TEXT.signIn}
            </ButtonLink>
          }
        />
      )}
    </AuthLayout>
  )
}
