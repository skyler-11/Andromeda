import { api, unwrap } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type AppMeta = components['schemas']['AppMeta']

export function fetchAppMeta(): Promise<AppMeta> {
  return unwrap(api.GET('/api/v1/meta'))
}
