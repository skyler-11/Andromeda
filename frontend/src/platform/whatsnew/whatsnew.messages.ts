export const WHATS_NEW_TEXT = {
  menuItem: "What's new",
  newBadge: 'New',
  title: "What's new",
  description: (version: string) => `Changes to this app, newest first. You are using version ${version}.`,
  emptyTitle: 'No release notes yet',
  emptyMessage: 'Changes will be listed here with each new version.',
} as const
