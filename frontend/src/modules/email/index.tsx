import { EnvelopeIcon } from '@heroicons/react/24/outline'

import type { FrontendModule } from '@/platform/registry/registry'

import { EmailOutboxRoute } from './EmailRoute.view'
import { EMAIL_TEXT } from './email.messages'

/** Frontend half of the backend `email` module. */
export const emailModule: FrontendModule = {
  name: 'email',
  nav: [
    {
      label: EMAIL_TEXT.nav,
      path: '/admin/email',
      icon: EnvelopeIcon,
      section: 'admin',
      minRole: 'ADMIN',
      description: EMAIL_TEXT.navDescription,
    },
  ],
  dashboardIcons: { email_failed: EnvelopeIcon },
  routes: [
    {
      path: 'admin/email',
      element: <EmailOutboxRoute />,
    },
  ],
}
