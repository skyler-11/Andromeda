/** Default text of the shared UI kit. Screens pass their own labels where the context differs. */
export const UI_TEXT = {
  loading: 'Loading…',
  updating: 'Updating results…',
  copied: 'Copied.',
  copyFailed: 'Could not copy. Select the text and copy it manually.',
  close: 'Close',
  cancel: 'Cancel',
  confirm: 'Confirm',
  dismiss: 'Dismiss',
  dismissNotification: 'Dismiss notification',
  notifications: 'Notifications',
  clearSearch: 'Clear search',
  search: 'Search',
  noResults: 'No results.',
  rowCount: (count: number) => `(${count.toLocaleString()} rows)`,
  actions: 'Actions',
  moreActions: (name: string) => `More actions for ${name}`,
  reference: 'Reference:',
  copyReference: (id: string) => `Copy reference ${id}`,
  previous: 'Previous',
  next: 'Next',
  pagination: 'Pagination',
  breadcrumb: 'Breadcrumb',
  selected: '(selected)',
  theme: 'Colour theme',
  themeModes: { light: 'Light', dark: 'Dark', system: 'System' },
  sessionExpiry: {
    title: 'Your session is about to expire',
    stayIn: 'Stay signed in',
    signOut: 'Sign out',
    limitTitle: 'Your session is about to end',
    acknowledge: 'OK',
    stayInFailed: 'Could not keep you signed in. Check your connection and try again.',
  },
} as const

export function pageSummary(page: number, totalPages: number): string {
  return totalPages > 0 ? `Page ${page} of ${totalPages}` : `Page ${page}`
}

function countdown(secondsLeft: number): string {
  const minutes = Math.floor(Math.max(0, secondsLeft) / 60)
  const seconds = String(Math.max(0, secondsLeft) % 60).padStart(2, '0')
  return `${minutes}:${seconds}`
}

export function sessionExpiryMessage(secondsLeft: number): string {
  return `For your security you will be signed out in ${countdown(secondsLeft)}.`
}

/** When the session's absolute limit binds: it cannot be extended, only ended at `endsAt`. */
export function sessionLimitMessage(secondsLeft: number, endsAt: Date): string {
  const time = endsAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return `This session has reached its time limit and cannot be extended. It ends at ${time} (in ${countdown(secondsLeft)}). Save your work, then sign in again.`
}
