import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from '@/app/App'
import { applyAccent, captureBrandColours, resolveAccent } from '@/platform/ui/theme/accent'
import { applyDensity, readStoredDensity } from '@/platform/ui/theme/density'
import { applyTheme, readStoredAccent, readThemeMode, resolveTheme } from '@/platform/ui/theme/theme'
import { installErrorReporting } from '@/platform/errors/reporting'
import { watchPageVisibility } from '@/platform/ui/motion'
import { installWebVitals } from '@/platform/vitals/vitals'
import './index.css'

// Report browser errors to the server log from the start, so crashes before sign-in are seen too.
installErrorReporting()
// Measure Web Vitals on every page, the sign-in page included (System health → Performance).
installWebVitals()

// Set the theme class, the user's accent and density before React renders, so a dark-mode user
// never sees a light flash. Done here rather than in an inline <script> so a strict
// Content-Security-Policy stays possible.
applyTheme(resolveTheme(readThemeMode()))
captureBrandColours()
const stored = readStoredAccent()
applyAccent(resolveAccent(stored.accent, stored.customAccent))
applyDensity(readStoredDensity())
// Pause CSS animations (loaders, hero decorations) while the tab is hidden.
watchPageVisibility()

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
