import { lazy, Suspense } from 'react'

import { Loading } from '@/platform/pages/pages.view'

// Loaded on first visit, so an enabled-but-unused module costs no startup download.
const SpreadsheetImportPage = lazy(() => import('./SpreadsheetImport.view').then((module) => ({ default: module.SpreadsheetImportPage })))

/** Route element. Any signed-in user; the API decides which imports each role may use. */
export function SpreadsheetImportRoute() {
  return (
    <Suspense fallback={<Loading />}>
      <SpreadsheetImportPage />
    </Suspense>
  )
}
