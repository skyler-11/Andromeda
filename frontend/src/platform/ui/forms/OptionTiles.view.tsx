import { useId, type ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'

export type OptionTile = {
  value: string
  label: string
  icon?: IconComponent
  /** Visual instead of an icon, e.g. a colour swatch. Decorative: the label names the option. */
  visual?: ReactNode
}

type OptionTilesProps = {
  legend: ReactNode
  name: string
  options: readonly OptionTile[]
  value: string
  onChange: (value: string) => void
  /** Tiles per row. */
  columns?: 2 | 3 | 4
  disabled?: boolean
  className?: string
}

const grids = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' }

/**
 * Native radios drawn as tiles: one tab stop, arrow keys move the choice, the legend names the
 * group. For small sets of visual choices such as theme, colour or layout.
 */
export function OptionTiles({ legend, name, options, value, onChange, columns = 3, disabled, className }: OptionTilesProps) {
  const groupId = useId()
  return (
    <fieldset disabled={disabled} className={cn('space-y-2', className)}>
      <legend className="text-sm font-medium text-fg">{legend}</legend>
      <div className={cn('grid gap-2', grids[columns])}>
        {options.map((option) => {
          const Icon = option.icon
          const id = `${groupId}-${option.value}`
          return (
            <label
              key={option.value}
              htmlFor={id}
              className={cn(
                'flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-border bg-surface px-2 py-2.5 text-center text-xs font-medium text-fg-muted transition',
                'hover:border-border-strong hover:text-fg',
                'has-checked:border-action-edge has-checked:bg-(--app-accent-quiet) has-checked:text-fg has-checked:elevate-sm',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--app-ring)',
                'has-disabled:cursor-not-allowed has-disabled:opacity-60',
              )}
            >
              <input
                id={id}
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {option.visual ?? (Icon && <Icon aria-hidden="true" className="size-5" />)}
              <span>{option.label}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
