export const AUTH_LAYOUT_TEXT = {
  tagline: 'Your workspace for everyday business tasks.',
  secure: 'Sessions are protected and expire automatically when unused.',
} as const

// The server's minimum (AUTH_PASSWORD_MIN_LENGTH, default 12) is the authority; this only saves a
// round trip for the common case and the server's message wins when they differ.
export const PASSWORD_MIN_LENGTH = 12

export const SET_PASSWORD_TEXT = {
  checking: 'Checking your link…',
  title: 'Set your password',
  forAccount: (displayName: string, username: string) => `Set a password for ${displayName} (${username})`,
  newPassword: 'New password',
  newPasswordHint: `At least ${PASSWORD_MIN_LENGTH} characters.`,
  repeat: 'Repeat new password',
  submit: 'Set password',
  submitting: 'Setting password…',
  tooShort: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
  mismatch: 'The passwords do not match.',
  invalidTitle: 'This link cannot be used',
  invalidMessage: 'It is invalid, has expired or was already used. Ask an administrator to send a new one.',
  doneTitle: 'Password set',
  signIn: 'Sign in',
  retry: 'Try again',
} as const

export const PASSWORD_LINK_ERROR_CODES = {
  invalid: 'PASSWORD_LINK_INVALID',
  malformed: 'VALIDATION_FAILED',
  policy: 'PASSWORD_POLICY',
} as const