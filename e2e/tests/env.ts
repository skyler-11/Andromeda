/** Values shared with scripts/start-server.mjs through settings.json. Synthetic test data only. */
import { readFileSync } from 'node:fs'

import settings from '../settings.json' with { type: 'json' }

export const PORT = settings.port
export const BASE_URL = `http://127.0.0.1:${PORT}`
export const ADMIN = settings.admin

/** The frontend's browser-storage prefix: VITE_APP_SHORT_NAME from the committed frontend/.env. */
function storagePrefix(): string {
  try {
    const env = readFileSync(new URL('../../frontend/.env', import.meta.url), 'utf8')
    return env.match(/^\s*VITE_APP_SHORT_NAME\s*=\s*(\S+)\s*$/m)?.[1] ?? 'andromeda'
  } catch {
    return 'andromeda'
  }
}

export const STORAGE_PREFIX = storagePrefix()
