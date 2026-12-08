import type { ReactNode } from 'react'

import { ConfirmProvider } from './feedback/ConfirmDialog.view'
import { ToastProvider } from './feedback/ToastProvider.view'
import { ThemeProvider } from './theme/ThemeProvider.view'

/** Everything the kit needs at the app root: theme, toasts and confirmations. */
export function UiProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <ConfirmProvider>{children}</ConfirmProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}
