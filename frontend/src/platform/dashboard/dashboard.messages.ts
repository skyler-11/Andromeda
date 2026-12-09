export type DayPart = 'morning' | 'afternoon' | 'evening'

export const DASHBOARD_TEXT = {
  greeting: (part: DayPart, name: string) => `Good ${part}, ${name}`,
  subtitle: 'Here is an overview of what needs your attention.',
  today: 'Today',
  modulesLabel: 'Enabled modules',
  modules: (names: readonly string[]) => names.join(', '),
  noModules: 'None',
  statsHeading: 'At a glance',
  quickLinksHeading: 'Quick links',
  loading: 'Loading overview…',
  loadFailed: 'The overview could not be loaded.',
  retry: 'Try again',
  allSet: {
    title: "You're all set",
    description: 'Nothing needs your attention right now. Use the menu to get to your work.',
  },
  open: 'Open',
} as const

/** Morning until noon, afternoon until 18:00, evening otherwise (including the small hours). */
export function dayPart(date: Date): DayPart {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 18) return 'afternoon'
  return 'evening'
}
