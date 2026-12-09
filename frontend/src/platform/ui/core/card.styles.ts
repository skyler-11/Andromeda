import { cn } from '@/platform/ui/cn'

const cardBase = 'rounded-lg border border-border bg-surface text-fg'
// Hairlines, not shadows: an interactive card answers with a stronger edge and a quiet fill.
const interactiveClasses = 'transition-colors hover:border-border-strong/60 hover:bg-row-hover'

/** Card look for elements that are not a <section>, e.g. a card-shaped router link. */
export function cardClasses({ interactive = false }: { interactive?: boolean } = {}): string {
  return cn(cardBase, interactive && interactiveClasses)
}
