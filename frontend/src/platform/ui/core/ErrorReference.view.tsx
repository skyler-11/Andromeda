import { ClipboardDocumentIcon } from '@heroicons/react/20/solid'

import { cn } from '@/platform/ui/cn'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { useToast } from '../feedback/toast.hook'

const SHOWN = 8

/**
 * "Reference: 4f1c2a9e…" with a copy button: the request ID of a failed call, for users to give
 * to support, who find it in the server log. The full value is read to screen readers and copied.
 */
export function ErrorReference({ value, className }: { value: string; className?: string }) {
  const toast = useToast()
  const short = value.length > SHOWN + 1 ? `${value.slice(0, SHOWN)}…` : value
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(UI_TEXT.copied)
    } catch {
      toast.error(UI_TEXT.copyFailed)
    }
  }
  return (
    <p className={cn('flex items-center gap-1 text-xs text-fg-muted', className)}>
      <span>{UI_TEXT.reference}</span>
      <code title={value} className="font-mono">
        <span aria-hidden="true">{short}</span>
        <span className="sr-only">{value}</span>
      </code>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={UI_TEXT.copyReference(value)}
        className="-my-1 inline-flex size-6 items-center justify-center rounded-sm text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
      >
        <ClipboardDocumentIcon aria-hidden="true" className="size-3.5" />
      </button>
    </p>
  )
}
