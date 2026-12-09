import { createContext, useContext } from 'react'

export type ToastTone = 'success' | 'error' | 'info'

export type ToastOptions = {
  title?: string
  /** Milliseconds before auto-dismiss; `null` keeps it until dismissed. Errors stay by default. */
  duration?: number | null
  /** The failed request's ID, shown as "Reference: …" with a copy button for support. */
  reference?: string | null
}

export type ToastApi = {
  show: (tone: ToastTone, message: string, options?: ToastOptions) => number
  success: (message: string, options?: ToastOptions) => number
  error: (message: string, options?: ToastOptions) => number
  info: (message: string, options?: ToastOptions) => number
  dismiss: (id: number) => void
}

export const ToastContext = createContext<ToastApi | undefined>(undefined)

export function useToast(): ToastApi {
  const toast = useContext(ToastContext)
  if (!toast) throw new Error('useToast must be used inside ToastProvider')
  return toast
}

export const DEFAULT_TOAST_DURATION = 5000

/** The exit animation's length (the `--motion-exit` token): a dismissed toast leaves after it. */
export const TOAST_EXIT_MS = 200
