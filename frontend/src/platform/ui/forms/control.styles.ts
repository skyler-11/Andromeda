/**
 * Shared look of text-like controls. The outline uses the strong hairline, which keeps 3:1 against
 * every control surface in both themes (WCAG 1.4.11). Dark inputs sit in the inset colour.
 */
export const controlClasses =
  'block min-h-control w-full rounded-sm border border-border-strong bg-surface px-3 dark:bg-inset py-[calc(var(--spacing-item)/2)] text-sm text-fg transition-colors ' +
  'hover:border-fg-muted placeholder:text-fg-muted disabled:cursor-not-allowed disabled:opacity-60 ' +
  'aria-invalid:border-danger-solid aria-invalid:ring-1 aria-invalid:ring-danger-solid'
