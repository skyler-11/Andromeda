export type PasswordDelivery = 'link' | 'password'

export const USERS_TEXT = {
  delivery: {
    legend: 'How will the user get their password?',
    createLink: 'Email a set-password link',
    createLinkHint: 'The user chooses their own password from a one-time link sent to their email address.',
    resetLink: 'Email a reset link',
    resetLinkHint: 'Their current password keeps working until the link is used.',
    password: 'Set a temporary password',
    passwordHint: 'You give the user a temporary password; they must change it at their next sign-in.',
  },
  emailRequiredForLink: 'Enter an email address to send the link.',
  controlCharacters: 'Remove line breaks, tabs and other hidden characters.',
  sendLink: 'Send link',
  sendingLink: 'Sending…',
  resetIntroPassword:
    "This signs out all of the user's sessions. They must change the temporary password at their next sign-in.",
  resetIntroLink: 'The user gets an email with a one-time link to choose a new password.',
  status: {
    locked: 'Locked',
    needsAdminUnlock: 'Needs admin unlock',
    lockedUntil: (time: string) => `Lock until ${time}`,
  },
  notLocked: (username: string) => `${username} is not locked; there is nothing to unlock.`,
} as const

/** Server error codes shown on a form field rather than above the form. */
export const USERS_ERROR_CODES = {
  emailRequired: 'USER_EMAIL_REQUIRED',
  linkUnavailable: 'PASSWORD_LINK_UNAVAILABLE',
  passwordPolicy: 'PASSWORD_POLICY',
  /** A validation detail type, not an error code: the 422 lists it per field. */
  controlCharacters: 'control_characters',
} as const
