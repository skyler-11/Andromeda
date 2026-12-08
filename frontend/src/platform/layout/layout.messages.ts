export const LAYOUT_TEXT = {
  skipToContent: 'Skip to content',
  mainNav: 'Main',
  openNav: 'Open navigation',
  closeNav: 'Close navigation',
  collapseNav: 'Collapse sidebar',
  expandNav: 'Expand sidebar',
  sections: { main: 'Main', admin: 'Administration' },
  home: 'Home',
  users: 'Users',
  usersDescription: 'Create accounts, reset passwords and manage roles.',
  version: (version: string) => `Version ${version}`,
} as const
