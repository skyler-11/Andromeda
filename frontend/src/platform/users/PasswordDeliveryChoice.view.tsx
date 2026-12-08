import { RadioGroup } from '@/platform/ui'

import { USERS_TEXT, type PasswordDelivery } from './users.messages'

type Props = {
  purpose: 'create' | 'reset'
  value: PasswordDelivery
  onChange: (value: PasswordDelivery) => void
  error?: string
}

/** Choice between an emailed one-time link and a temporary password; only shown when links work. */
export function PasswordDeliveryChoice({ purpose, value, onChange, error }: Props) {
  const text = USERS_TEXT.delivery
  return (
    <RadioGroup
      legend={text.legend}
      name={`${purpose}-password-delivery`}
      value={value}
      onChange={(next) => onChange(next === 'password' ? 'password' : 'link')}
      error={error}
      options={[
        {
          value: 'link',
          label: purpose === 'create' ? text.createLink : text.resetLink,
          description: purpose === 'create' ? text.createLinkHint : text.resetLinkHint,
        },
        { value: 'password', label: text.password, description: text.passwordHint },
      ]}
    />
  )
}
