import type { FrontendModule } from '@/platform/registry/registry'

import { SPREADSHEET_IMPORT_MODULE } from './imports.paths'
import { SpreadsheetImportRoute } from './ImportRoute.view'

/**
 * Frontend half of the backend `spreadsheet_import` module. It has no menu entry: features link
 * to `importPath(key)` from their own pages.
 */
export const spreadsheetImportModule: FrontendModule = {
  name: SPREADSHEET_IMPORT_MODULE,
  nav: [],
  routes: [{ path: 'imports/:key', element: <SpreadsheetImportRoute /> }],
}
