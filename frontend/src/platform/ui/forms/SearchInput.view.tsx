import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/20/solid'
import { useEffect, useRef } from 'react'

import { cn } from '@/platform/ui/cn'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import type { InputProps } from './Input.view'
import { Input } from './Input.view'

export type SearchInputProps = Omit<InputProps, 'type' | 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
  /** Called with the trimmed text once typing pauses for `debounceMs`, and at once when cleared. */
  onSearch?: (value: string) => void
  debounceMs?: number
}

export function SearchInput({ value, onChange, onSearch, debounceMs = 300, className, ref, ...props }: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const latestSearch = useRef(onSearch)
  const lastSearched = useRef(value.trim())

  useEffect(() => {
    latestSearch.current = onSearch
  }, [onSearch])

  useEffect(() => {
    const query = value.trim()
    if (query === lastSearched.current) return
    const timer = window.setTimeout(() => {
      lastSearched.current = query
      latestSearch.current?.(query)
    }, debounceMs)
    return () => window.clearTimeout(timer)
  }, [value, debounceMs])

  function clear() {
    onChange('')
    lastSearched.current = ''
    latestSearch.current?.('')
    inputRef.current?.focus()
  }

  return (
    <div className={cn('relative', className)}>
      <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted" />
      <Input
        {...props}
        ref={(element) => {
          inputRef.current = element
          if (typeof ref === 'function') ref(element)
          else if (ref) ref.current = element
        }}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && !props.disabled && (
        <button
          type="button"
          onClick={clear}
          aria-label={UI_TEXT.clearSearch}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-fg-muted hover:text-fg"
        >
          <XMarkIcon aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  )
}
