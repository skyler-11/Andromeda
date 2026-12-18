import { CheckIcon } from '@heroicons/react/20/solid'

import { cn } from '@/platform/ui/cn'

type StepperProps = {
  label: string
  steps: readonly string[]
  currentIndex: number
  complete?: boolean
}

export function Stepper({ label, steps, currentIndex, complete = false }: StepperProps) {
  return (
    <ol aria-label={label} className="flex items-center gap-2 text-xs font-medium sm:gap-4 sm:text-sm">
      {steps.map((step, index) => {
        const done = complete || index < currentIndex
        const current = index === currentIndex
        return (
          <li key={step} aria-current={current ? 'step' : undefined}
            className={cn('flex min-w-0 items-center gap-2 not-last:flex-1', done ? 'text-success-soft-fg' : current ? 'text-accent' : 'text-fg-muted')}>
            <span className="flex min-w-0 flex-col items-center gap-1 sm:flex-row sm:gap-2">
              <span aria-hidden="true" className={cn('grid size-7 shrink-0 place-items-center rounded-full border',
                done ? 'border-current bg-success-soft' : current ? 'border-current bg-accent-quiet' : 'border-border')}>
                {done ? <CheckIcon className="size-4" /> : index + 1}
              </span>
              <span className="text-center wrap-anywhere">{step}</span>
            </span>
            {index < steps.length - 1 && <span aria-hidden="true" className={cn('h-px flex-1', done ? 'bg-current' : 'bg-border')} />}
          </li>
        )
      })}
    </ol>
  )
}
