import { ArrowUpTrayIcon } from '@heroicons/react/24/outline'
import { useId, useRef, useState, type DragEvent } from 'react'

import { Button, buttonClasses, cn } from '@/platform/ui'

import { IMPORT_TEXT } from './imports.messages'

const TEXT = IMPORT_TEXT.choose
const XLSX_TYPES = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** A drop zone that is also a labelled, keyboard-reachable file input. */
export function FilePicker({ disabled, onFile, replace = false }: { disabled: boolean; onFile: (file: File) => void; replace?: boolean }) {
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  function take(files: FileList | null) {
    const file = files?.[0]
    if (file) onFile(file)
    // Lets the same file be chosen again after it was edited.
    if (input.current) input.current.value = ''
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    setOver(false)
    if (!disabled) take(event.dataTransfer.files)
  }

  const picker = (
    <input
      ref={input}
      id={inputId}
      type="file"
      aria-label={TEXT.label}
      accept={XLSX_TYPES}
      disabled={disabled}
      hidden={replace}
      className="sr-only"
      onChange={(event) => take(event.target.files)}
    />
  )
  if (replace) {
    return (
      <>
        {picker}
        <Button variant="outline" disabled={disabled} onClick={() => input.current?.click()}>{IMPORT_TEXT.review.replace}</Button>
      </>
    )
  }
  return (
    <label
      htmlFor={inputId}
      onDragOver={(event) => {
        event.preventDefault()
        if (!disabled) setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cn(
        'flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border px-6 py-10 text-center text-sm text-fg-muted transition-colors',
        'hover:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--app-ring)',
        over && 'border-accent bg-accent-quiet',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      <ArrowUpTrayIcon aria-hidden="true" className="size-8 text-accent" />
      <span className="font-medium text-fg">{TEXT.drop}</span>
      <span className={buttonClasses({})}>{TEXT.browse}</span>
      {picker}
    </label>
  )
}
