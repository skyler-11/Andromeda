export const AUDIT_TEXT = {
  nav: 'Audit log',
  navDescription: 'Review sign-ins and administrator changes.',
  title: 'Audit log',
  description: 'Who did what, and when. Newest first.',
  caption: 'Audit events',
  filterDescription: 'Filter the activity you need to investigate.',
  loading: 'Loading audit events…',
  empty: 'No events match these filters.',
  filters: {
    action: 'Action',
    allActions: 'All actions',
    outcome: 'Outcome',
    allOutcomes: 'All outcomes',
    actor: 'Actor',
    actorPlaceholder: 'Username',
    from: 'From',
    to: 'To',
    clear: 'Clear filters',
  },
  outcomes: { success: 'Success', failure: 'Failure' },
  columns: { time: 'Time', action: 'Action', outcome: 'Outcome', actor: 'Actor', target: 'Target', clientIp: 'Client IP' },
  invalidRange: 'The start date must be on or before the end date.',
  retry: 'Retry',
  none: '-',
  itemLabel: { one: 'event', other: 'events' },
  details: {
    open: (id: number) => `Details for event ${id}`,
    button: 'Details',
    title: (id: number) => `Event ${id}`,
    requestId: 'Request ID',
    copy: 'Copy request ID',
    copied: 'Request ID copied.',
    copyFailed: 'The request ID could not be copied. Select it and copy it manually.',
    empty: 'No further details were recorded.',
    close: 'Close',
  },
} as const

export const AUDIT_ERROR_CODES = { invalidRange: 'AUDIT_INVALID_RANGE' } as const

/** System health → Retention panel for the audit trail. */
export const AUDIT_RETENTION_TEXT = {
  title: 'Delete old audit events',
  description:
    'Deletes events that occurred before the cut-off. The deletion itself is recorded in the audit log, and the daily retention job keeps running.',
  review: (count: number) => `${count.toLocaleString()} ${count === 1 ? 'event' : 'events'} will be deleted.`,
  nothing: 'No audit events occurred before the cut-off. Choose a later date.',
  loading: 'Counting events…',
  exportCsv: 'Export CSV',
  exportXlsx: 'Export Excel',
  exportLimit: 'Exports hold at most 100,000 events; choose an earlier cut-off for more.',
  result: (count: number) => (count === 0 ? 'No events needed deleting.' : `Deleted ${count.toLocaleString()} ${count === 1 ? 'event' : 'events'}.`),
} as const
