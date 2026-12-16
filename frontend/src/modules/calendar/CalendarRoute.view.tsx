import { lazy, Suspense } from 'react'

import { Loading } from '@/platform/pages/pages.view'

const CalendarPage = lazy(() => import('./Calendar.view'))

export function CalendarRoute() {
  return <Suspense fallback={<Loading />}><CalendarPage /></Suspense>
}
