/** Default text of the shared UI kit. Screens pass their own labels where the context differs. */
export const UI_TEXT = {
  loading: 'Loading…',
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
  },
} as const

export function pageSummary(page: number, totalPages: number): string {
  return totalPages > 0 ? `Page ${page} of ${totalPages}` : `Page ${page}`
}

export function sessionExpiryMessage(secondsLeft: number): string {
  const minutes = Math.floor(Math.max(0, secondsLeft) / 60)
  const seconds = String(Math.max(0, secondsLeft) % 60).padStart(2, '0')
  return `For your security you will be signed out in ${minutes}:${seconds}.`
}
