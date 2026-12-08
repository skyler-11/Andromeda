import { createContext, useContext, type ReactNode } from 'react'

export type ConfirmOptions = {
  title: ReactNode
  message?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  /** "danger" for destructive actions: red confirm button. */
  tone?: 'primary' | 'danger'
}

/** Resolves true when the user confirms, false on cancel, Escape or backdrop click. */
export type Confirm = (options: ConfirmOptions) => Promise<boolean>

export const ConfirmContext = createContext<Confirm | undefined>(undefined)

export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext)
  if (!confirm) throw new Error('useConfirm must be used inside ConfirmProvider')
  return confirm
}
