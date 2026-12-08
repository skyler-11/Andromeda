type ClassValue = string | false | null | undefined

/** Join class names, skipping falsy values. Passthrough classes are appended, not merged. */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ')
}
