import { lazy, Suspense } from 'react'

import { Loading } from '@/platform/pages/pages.view'

// Loaded on first visit, so the feature costs nothing on the first screen.
const RequestsPage = lazy(() => import('./Requests.view').then((module) => ({ default: module.RequestsPage })))
const RequestDetailPage = lazy(() => import('./RequestDetail.view').then((module) => ({ default: module.RequestDetailPage })))

/** Every signed-in user; the API decides what each one may see and do. */
export function RequestsRoute() {
  return (
    <Suspense fallback={<Loading />}>
      <RequestsPage />
    </Suspense>
  )
}

export function RequestDetailRoute() {
  return (
    <Suspense fallback={<Loading />}>
      <RequestDetailPage />
    </Suspense>
  )
}
