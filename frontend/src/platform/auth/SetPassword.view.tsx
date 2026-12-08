import { CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { useState, type FormEvent, type ReactNode } from 'react'

import { Button, ButtonLink, Field, IconTile, Input, Spinner, type Tint } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import { AuthLayout } from './AuthLayout.view'
import type { PasswordLinkAccount } from './auth.api'
import { PASSWORD_LINK_ERROR_CODES, PASSWORD_MIN_LENGTH, SET_PASSWORD_TEXT as TEXT } from './auth.messages'
import { errorCode, errorMessage } from './form'
import { FormError } from './form.view'
import { usePasswordLink } from './passwordLink.hook'

type FieldErrors = { password?: string; repeat?: string }

type OutcomeProps = { icon: IconComponent; tint: Tint; title: string; message: string; role: 'alert' | 'status'; action?: ReactNode }

/** End states (invalid link, password set): the page's heading, an explanation and the next step. */
function Outcome({ icon, tint, title, message, role, action }: OutcomeProps) {
  return (
    <div role={role} className="flex flex-col items-center gap-3 py-2 text-center">
      <IconTile icon={icon} tint={tint} size="lg" />
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="text-fg-muted">{message}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

function SetPasswordForm({ account, complete }: { account: PasswordLinkAccount; complete: (password: string) => Promise<void> }) {
  const [errors, setErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('newPassword'))
    setError(undefined)
    if (password.length < PASSWORD_MIN_LENGTH) return setErrors({ password: TEXT.tooShort })
    if (password !== form.get('repeatPassword')) return setErrors({ repeat: TEXT.mismatch })
    setErrors({})
    setPending(true)
    try {
      await complete(password)
    } catch (caught) {
      if (errorCode(caught) === PASSWORD_LINK_ERROR_CODES.policy) setErrors({ password: errorMessage(caught) })
      else setError(errorMessage(caught))
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{TEXT.title}</h1>
        <p className="text-sm text-fg-muted">{TEXT.forAccount(account.displayName, account.username)}</p>
      </div>
      {/* Lets password managers file the new password under the right account. */}
      <input type="text" name="username" autoComplete="username" value={account.username} readOnly hidden />
      <FormError message={error} />
      <Field label={TEXT.newPassword} id="new-password" hint={TEXT.newPasswordHint} error={errors.password} required>
        <Input name="newPassword" type="password" autoComplete="new-password" maxLength={1024} autoFocus />
      </Field>
      <Field label={TEXT.repeat} id="repeat-password" error={errors.repeat} required>
        <Input name="repeatPassword" type="password" autoComplete="new-password" maxLength={1024} />
      </Field>
      <Button type="submit" size="lg" fullWidth loading={pending}>
        {pending ? TEXT.submitting : TEXT.submit}
      </Button>
    </form>
  )
}

/**
 * Public page reached from an emailed one-time link (`/set-password#token=...`). It works signed
 * in or out and never redirects: the link, not the session, decides which account it is for.
 */
export function SetPasswordPage({ appName }: { appName: string }) {
  const { state, retry, complete } = usePasswordLink()
  return (
    <AuthLayout appName={appName}>
      {state.status === 'checking' && (
        <p role="status" className="flex items-center gap-3 text-fg-muted">
          <Spinner label={null} />
          {TEXT.checking}
        </p>
      )}
      {state.status === 'invalid' && (
        <Outcome role="alert" icon={ExclamationTriangleIcon} tint="warning" title={TEXT.invalidTitle} message={TEXT.invalidMessage} />
      )}
      {state.status === 'error' && (
        <div className="space-y-4">
          <FormError message={errorMessage(state.error)} />
          <Button variant="outline" onClick={retry}>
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
          action={<ButtonLink to="/login">{TEXT.signIn}</ButtonLink>}
        />
      )}
    </AuthLayout>
  )
}
