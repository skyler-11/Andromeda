/** Name of the backend module, and the page of one import; features link to it when enabled. */
export const SPREADSHEET_IMPORT_MODULE = 'spreadsheet_import'

export function importPath(key: string): string {
  return `/imports/${encodeURIComponent(key)}`
}
