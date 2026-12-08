import type { AccentPaletteId } from '@/platform/ui/theme/accent'

export const PREFERENCES_TEXT = {
  open: 'Personalize',
  title: 'Personalize',
  description: 'Saved to your account, so it follows you to other devices.',
  theme: 'Theme',
  themes: { light: 'Light', dark: 'Dark', system: 'System' },
  accent: 'Accent colour',
  brand: 'Brand',
  palettes: {
    ocean: 'Ocean',
    teal: 'Teal',
    forest: 'Forest',
    violet: 'Violet',
    rose: 'Rose',
    amber: 'Amber',
  } satisfies Record<AccentPaletteId, string>,
  custom: 'Custom',
  customColour: 'Custom colour',
  pickColour: 'Pick a custom colour',
  customHint: 'Six hex digits, e.g. #2563eb.',
  invalidColour: 'Enter a colour as # followed by six hex digits, e.g. #2563eb.',
  apply: 'Apply',
  adjusted: 'Adjusted for readability',
  adjustedDetail: (light: string, dark: string) =>
    `Shown as ${light} in light mode and ${dark} in dark mode, so labels and controls keep enough contrast.`,
  layout: 'Navigation',
  layouts: { sidebar: 'Sidebar', top: 'Top bar' },
  layoutHints: { sidebar: 'Sections in a column on the left.', top: 'A bar under the header, with menus for sections.' },
  saving: 'Saving…',
  saveFailed: (reason: string) => `Your preferences were not saved: ${reason}`,
} as const
