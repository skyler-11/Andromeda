import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from '@/app/App'
import { applyTheme, readThemeMode, resolveTheme } from '@/platform/ui/theme/theme'
import './index.css'

// Set the theme class before React renders so a dark-mode user never sees a light flash.
// Done here rather than in an inline <script> so a strict Content-Security-Policy stays possible.
applyTheme(resolveTheme(readThemeMode()))

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
