import type { FrontendModule } from '@/platform/registry/registry'

import { auditModule } from './audit'
import { calendarModule } from './calendar'
import { emailModule } from './email'
import { spreadsheetImportModule } from './spreadsheet-import'

/**
 * Frontend halves of optional modules. Listing a module here does not enable it: the backend's
 * `/api/v1/meta` decides which modules are active.
 */
export const MODULE_CATALOG: FrontendModule[] = [auditModule, calendarModule, emailModule, spreadsheetImportModule]
