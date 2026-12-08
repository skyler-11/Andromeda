/** Shared look of text-like controls; the border meets 3:1 against the surface in both themes. */
export const controlClasses =
  'block w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-fg elevate-sm transition-colors ' +
  'hover:border-fg-muted ' +
  'placeholder:text-fg-muted disabled:cursor-not-allowed disabled:opacity-60 ' +
  'aria-invalid:border-danger-solid aria-invalid:ring-1 aria-invalid:ring-danger-solid'
