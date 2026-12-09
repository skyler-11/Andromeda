import { InformationCircleIcon, XCircleIcon, XMarkIcon } from '@heroicons/react/20/solid'
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'
import { ErrorReference } from '@/platform/ui/core/ErrorReference.view'
import { noticeIconClasses } from '@/platform/ui/core/tone'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { DEFAULT_TOAST_DURATION, TOAST_EXIT_MS, ToastContext, type ToastApi, type ToastOptions, type ToastTone } from './toast.hook'

type ToastEntry = {
  id: number
  tone: ToastTone
  message: string
  title?: string
  reference?: string | null
  duration: number | null
  leaving: boolean
}

/** A filled circle whose check draws itself in (shown whole under reduced motion). */
function DrawnCheckIcon(props: ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" {...props}>
      <circle cx="10" cy="10" r="8" />
      <path
        pathLength={1}
        d="M6.5 10.25 L9 12.75 L13.5 7.5"
        fill="none"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-check-draw stroke-surface-raised"
      />
    </svg>
  )
}

const icons = { success: DrawnCheckIcon, error: XCircleIcon, info: InformationCircleIcon }
const iconTones = { success: noticeIconClasses.success, error: noticeIconClasses.danger, info: noticeIconClasses.info }

function ToastCard({ toast, onDismiss }: { toast: ToastEntry; onDismiss: (id: number) => void }) {
  const Icon = icons[toast.tone]
  useEffect(() => {
    if (toast.duration === null) return
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.duration)
    return () => window.clearTimeout(timer)
  }, [toast.id, toast.duration, onDismiss])

  return (
    <div
      className={cn(
        'pointer-events-auto flex w-full gap-3 rounded-md border border-border bg-surface-raised p-3.5 text-sm text-fg shadow-float',
        toast.leaving ? 'animate-toast-out' : 'animate-toast-in',
      )}
    >
      <Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', iconTones[toast.tone])} />
      <div className="min-w-0 flex-1 space-y-0.5">
        {toast.title && <p className="font-semibold">{toast.title}</p>}
        <p>{toast.message}</p>
        {toast.reference && <ErrorReference value={toast.reference} />}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label={UI_TEXT.dismissNotification}
        className="-m-1 inline-flex size-6 items-center justify-center self-start rounded-sm text-fg-muted hover:bg-surface-muted hover:text-fg"
      >
        <XMarkIcon aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}

/**
 * Notifications. The two live regions are always rendered (empty), because screen readers only
 * announce changes to regions that already exist. Errors use the assertive region and stay until
 * dismissed, so nobody misses them; other toasts are polite and auto-dismiss. A dismissed toast
 * plays its exit animation, then leaves.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)))
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), TOAST_EXIT_MS)
  }, [])

  const show = useCallback((tone: ToastTone, message: string, options: ToastOptions = {}) => {
    const id = nextId.current++
    const duration = options.duration !== undefined ? options.duration : tone === 'error' ? null : DEFAULT_TOAST_DURATION
    setToasts((current) => [...current, { id, tone, message, title: options.title, reference: options.reference, duration, leaving: false }])
    return id
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      show,
      dismiss,
      success: (message, options) => show('success', message, options),
      error: (message, options) => show('error', message, options),
      info: (message, options) => show('info', message, options),
    }),
    [show, dismiss],
  )

  const region = (live: 'polite' | 'assertive', match: (toast: ToastEntry) => boolean) => (
    <div aria-live={live} aria-atomic="false" className="flex flex-col gap-2">
      {toasts.filter(match).map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />
      ))}
    </div>
  )

  return (
    <ToastContext value={api}>
      {children}
      <section
        aria-label={UI_TEXT.notifications}
        className="pointer-events-none fixed inset-x-3 bottom-3 z-[60] flex flex-col gap-2 sm:right-4 sm:bottom-4 sm:left-auto sm:w-96"
      >
        {region('assertive', (toast) => toast.tone === 'error')}
        {region('polite', (toast) => toast.tone !== 'error')}
      </section>
    </ToastContext>
  )
}
