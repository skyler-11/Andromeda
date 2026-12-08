import type { ReactNode } from 'react'

import { ThemeContext, useThemeState } from './theme.hook'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useThemeState()
  return <ThemeContext value={theme}>{children}</ThemeContext>
}
