import { Description, Field as HeadlessField, Label, Switch as HeadlessSwitch } from '@headlessui/react'
import type { ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'

type SwitchProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  label: ReactNode
  description?: ReactNode
  disabled?: boolean
  name?: string
  className?: string
}

/** On/off setting that takes effect immediately; use a Checkbox for choices submitted with a form. */
export function Switch({ checked, onChange, label, description, disabled, name, className }: SwitchProps) {
  return (
    <HeadlessField disabled={disabled} className={cn('flex items-start justify-between gap-4', className)}>
      <div className="text-sm">
        <Label className="font-medium text-fg data-disabled:opacity-60">{label}</Label>
        {description && <Description className="text-fg-muted">{description}</Description>}
      </div>
      <HeadlessSwitch
        checked={checked}
        onChange={onChange}
        name={name}
        className={cn(
          'group relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2',
          'border-border-strong bg-surface-muted transition-colors data-checked:border-action-edge data-checked:bg-action',
          'data-disabled:cursor-not-allowed data-disabled:opacity-60',
        )}
      >
        <span
          aria-hidden="true"
          className="size-4 translate-x-0.5 rounded-full bg-fg-muted transition-transform group-data-checked:translate-x-5.5 group-data-checked:bg-on-action"
        />
      </HeadlessSwitch>
    </HeadlessField>
  )
}
