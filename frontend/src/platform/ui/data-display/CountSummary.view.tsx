import { cn } from '@/platform/ui/cn'

type Count = { label: string; count: number; tone?: 'success' | 'warning' }

export function CountSummary({ items }: { items: readonly Count[] }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))] gap-2 sm:gap-3">
      {items.map(({ label, count, tone }) => (
        <div key={label} className={cn('rounded-xl border border-border bg-surface p-2 wrap-anywhere sm:p-4',
          tone === 'success' && 'text-success-soft-fg', tone === 'warning' && 'text-warning-soft-fg')}>
          <dt className={cn('text-xs sm:text-sm', !tone && 'text-fg-muted')}>{label}</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums sm:text-2xl">{count.toLocaleString()}</dd>
        </div>
      ))}
    </dl>
  )
}
