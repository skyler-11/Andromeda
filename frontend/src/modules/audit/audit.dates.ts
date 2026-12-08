/** Parse a native date input value (`YYYY-MM-DD`) as local midnight; undefined when empty or invalid. */
function localMidnight(value: string, dayOffset = 0): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return undefined
  const [, year, month, day] = match
  return new Date(Number(year), Number(month) - 1, Number(day) + dayOffset)
}

/** Inclusive start of the chosen day in the user's time zone, as ISO-8601 UTC. */
export function startOfDayIso(value: string): string | undefined {
  return localMidnight(value)?.toISOString()
}

/** Exclusive end: start of the following day, so the whole chosen day is included. */
export function startOfNextDayIso(value: string): string | undefined {
  return localMidnight(value, 1)?.toISOString()
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString()
}
