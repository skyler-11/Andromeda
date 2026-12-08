import { cn } from '@/platform/ui/cn'

const cardBase = 'rounded-2xl border border-border bg-surface text-fg elevate-md'
const interactiveClasses = 'transition duration-200 hover:-translate-y-0.5 hover:elevate-xl'

/** Card look for elements that are not a <section>, e.g. a card-shaped router link. */
export function cardClasses({ interactive = false }: { interactive?: boolean } = {}): string {
  return cn(cardBase, interactive && interactiveClasses)
}
