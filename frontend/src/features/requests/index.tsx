import { ClipboardDocumentCheckIcon, InboxStackIcon } from '@heroicons/react/24/outline'

import type { FrontendFeature } from '@/platform/registry/registry'

import { REQUESTS_TEXT } from './requests.messages'
import { RequestDetailRoute, RequestsRoute } from './RequestsRoute.view'

/** Example feature: delete this folder and its line in `src/features/index.ts` (and `help.ts`). */
export const requestsFeature: FrontendFeature = {
  nav: [{ label: REQUESTS_TEXT.nav, path: '/requests', icon: InboxStackIcon, description: REQUESTS_TEXT.navDescription }],
  routes: [
    { path: 'requests', element: <RequestsRoute /> },
    { path: 'requests/:requestId', element: <RequestDetailRoute /> },
  ],
  // Keys of the backend's cards in `features/requests/dashboard.py`.
  dashboardIcons: { requests_pending_review: ClipboardDocumentCheckIcon, requests_mine_open: InboxStackIcon },
}
