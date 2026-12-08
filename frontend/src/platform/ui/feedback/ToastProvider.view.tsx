import { CheckCircleIcon, InformationCircleIcon, XCircleIcon, XMarkIcon } from '@heroicons/react/20/solid'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'
import { toneClasses } from '@/platform/ui/core/tone'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { DEFAULT_TOAST_DURATION, ToastContext, type ToastApi, type ToastOptions, type ToastTone } from './toast.hook'

type ToastEntry = { id: number; tone: ToastTone; message: string; title?: string; duration: number | null }

const icons = { success: CheckCircleIcon, error: XCircleIcon, info: InformationCircleIcon }
const tones = { success: toneClasses.success, error: toneClasses.danger, info: toneClasses.info }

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
        'pointer-events-auto flex w-full animate-toast-in gap-3 rounded-xl border p-4 text-sm elevate-xl',
        tones[toast.tone],
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        {toast.title && <p className="font-semibold">{toast.title}</p>}
        <p>{toast.message}</p>
      </div>
      <button type="button" onClick={() => onDismiss(toast.id)} aria-label={UI_TEXT.dismissNotification} className="self-start rounded p-0.5">
        <XMarkIcon aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}

/**
 * Notifications. The two live regions are always rendered (empty), because screen readers only
 * announce changes to regions that already exist. Errors use the assertive region and stay until
 * dismissed, so nobody misses them; other toasts are polite and auto-dismiss.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), [])

  const show = useCallback((tone: ToastTone, message: string, options: ToastOptions = {}) => {
    const id = nextId.current++
    const duration = options.duration !== undefined ? options.duration : tone === 'error' ? null : DEFAULT_TOAST_DURATION
    setToasts((current) => [...current, { id, tone, message, title: options.title, duration }])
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
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col gap-2 sm:left-auto sm:w-96"
      >
        {region('assertive', (toast) => toast.tone === 'error')}
        {region('polite', (toast) => toast.tone !== 'error')}
      </section>
    </ToastContext>
  )
}
