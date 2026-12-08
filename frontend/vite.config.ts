import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * The app's CHANGELOG.md (repository root) as the module `virtual:app-changelog`: its text, read at
 * build time for What's new. A virtual module instead of a `?raw` import, so the dev server does not
 * have to serve files outside frontend/ (which would include backend/.env).
 */
function appChangelog(): Plugin {
  const file = fileURLToPath(new URL('../CHANGELOG.md', import.meta.url))
  const id = 'virtual:app-changelog'
  return {
    name: 'app-changelog',
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load(loaded) {
      if (loaded !== `\0${id}`) return null
      this.addWatchFile(file)
      return `export default ${JSON.stringify(readFileSync(file, 'utf8'))}`
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), appChangelog()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: they change less often than app code, so browsers keep them
        // cached across releases. Only libraries every page needs; Chart.js, the Markdown renderer
        // and the virtualizer stay in the lazy chunks that use them.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'router', test: /node_modules[\\/]react-router[\\/]/ },
            { name: 'headlessui', test: /node_modules[\\/](@headlessui|@floating-ui|@react-aria|@react-stately|@swc|react-aria|tabbable|use-sync-external-store)[\\/]/ },
            { name: 'tanstack-query', test: /node_modules[\\/]@tanstack[\\/](query-core|react-query)[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    // Same-origin API in development, matching the reverse-proxy layout in production.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
