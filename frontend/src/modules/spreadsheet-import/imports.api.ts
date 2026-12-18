import { api, unwrap, unwrapWithMessage } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type ImportDefinition = components['schemas']['ImportDefinitionOut']
export type ImportColumn = components['schemas']['ImportColumnOut']
export type ImportPreview = components['schemas']['ImportPreview']
export type PreviewRow = components['schemas']['PreviewRow']
export type ImportResult = components['schemas']['ImportResult']

export function templateUrl(key: string): string {
  return `/api/v1/imports/${encodeURIComponent(key)}/template`
}

function formData(fields: Record<string, string | Blob>): FormData {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.append(name, value)
  return form
}

export function getImport(key: string, signal: AbortSignal): Promise<ImportDefinition> {
  return unwrap(api.GET('/api/v1/imports/{key}', { params: { path: { key } }, signal }))
}

/** Checks every row; nothing is saved. */
export function previewImport(key: string, file: File): Promise<ImportPreview> {
  return unwrap(
    api.POST('/api/v1/imports/{key}/preview', {
      params: { path: { key } },
      // The generated type describes the form fields; the request itself is multipart.
      body: { file: '' },
      bodySerializer: () => formData({ file }),
    }),
  )
}

/** Sends the same file again with its preview checksum, so a changed file is refused. */
export function commitImport(
  key: string, file: File, { sha256, operationId }: ImportPreview, skipInvalid: boolean,
): Promise<{ data: ImportResult; message: string }> {
  return unwrapWithMessage(
    api.POST('/api/v1/imports/{key}/commit', {
      params: { path: { key } },
      body: { file: '', sha256, operationId, skipInvalid },
      bodySerializer: () => formData({ file, sha256, operationId, skipInvalid: String(skipInvalid) }),
    }),
  )
}
