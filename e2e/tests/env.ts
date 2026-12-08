/** Values shared with scripts/start-server.mjs through settings.json. Synthetic test data only. */
import settings from '../settings.json' with { type: 'json' }

export const PORT = settings.port
export const BASE_URL = `http://127.0.0.1:${PORT}`
export const ADMIN = settings.admin
