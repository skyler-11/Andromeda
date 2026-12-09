export const AUTH_LAYOUT_TEXT = {
  tilesLabel: 'About this app',
} as const

export const SIGN_IN_TEXT = {
  /** The browser tab's title. */
  pageTitle: 'Sign in',
  title: 'Welcome back',
  subtitle: (appName: string) => `Sign in to ${appName}`,
  help: 'Use the account your administrator gave you.',
  username: 'Username',
  password: 'Password',
  submit: 'Sign in',
  submitting: 'Signing in…',
  /** The button while a rate limit lasts; the alert above says why. */
  waiting: (seconds: number) => `Try again in ${seconds} s`,
  /** The small link back to an app's public landing page, when it has one. */
  about: (appName: string) => `About ${appName}`,
  /** Why this page is showing, after a session ended on its own or in another tab. */
  ended: 'Your session has ended. Sign in again to continue.',
  otherTab: 'You signed out in another tab.',
} as const

/** Sign-in refusals that the page treats specially. */
export const SIGN_IN_ERROR_CODES = {
  invalid: 'INVALID_CREDENTIALS',
} as const

export const CHANGE_PASSWORD_TEXT = {
  title: 'Change password',
  description: 'Other devices are signed out when you change it.',
  forcedDescription: 'You must choose a new password before continuing.',
  cardTitle: 'Choose a new password',
  cardDescription: 'Use a long passphrase you do not use anywhere else.',
  current: 'Current password',
  newPassword: 'New password',
  repeat: 'Repeat new password',
  mismatch: 'The new passwords do not match.',
  submit: 'Change password',
  submitting: 'Saving…',
  done: 'Password changed. Other devices have been signed out.',
  signOut: 'Sign out',
} as const

// The server's minimum (AUTH_PASSWORD_MIN_LENGTH, default 12) is the authority; this only saves a
// round trip for the common case and the server's message wins when they differ.
export const PASSWORD_MIN_LENGTH = 12

export const SET_PASSWORD_TEXT = {
  checking: 'Checking your link…',
  /** The browser tab's title. */
  pageTitle: 'Set password',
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
/** The side panel beside password forms: the rules the server applies and how to pick well. */
export const PASSWORD_TIPS_TEXT = {
  title: 'A good password',
  rulesHeading: 'Rules',
  rules: [
    `At least ${PASSWORD_MIN_LENGTH} characters (the default; your administrator may require more).`,
    'Different from your current password.',
  ],
  tipsHeading: 'Tips',
  tips: [
    'A passphrase of four or more unrelated words is long and easy to remember.',
    'Do not reuse a password from another site or app.',
    'A password manager can create and remember it for you.',
  ],
  afterHeading: 'After you change it',
  after: 'Other devices are signed out. This browser stays signed in.',
} as const
