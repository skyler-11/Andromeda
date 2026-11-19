import { api, configureCsrf, unwrap } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type AppMeta = components['schemas']['AppMeta']

export async function fetchAppMeta(): Promise<AppMeta> {
  const meta = await unwrap(api.GET('/api/v1/meta'))
  configureCsrf(meta.auth)
  return meta
}
