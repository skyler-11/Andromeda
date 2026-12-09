import { ClipboardDocumentListIcon, ShieldExclamationIcon } from '@heroicons/react/24/outline'

import type { FrontendModule } from '@/platform/registry/registry'

import { AuditLogRoute, AuditRetentionPanel } from './AuditRoute.view'
import { AUDIT_TEXT } from './audit.messages'

/** Frontend half of the backend `audit` module. */
export const auditModule: FrontendModule = {
  name: 'audit',
  nav: [
    {
      label: AUDIT_TEXT.nav,
      path: '/admin/audit',
      icon: ClipboardDocumentListIcon,
      section: 'admin',
      minRole: 'ADMIN',
      description: AUDIT_TEXT.navDescription,
    },
  ],
  dashboardIcons: { failed_sign_ins_24h: ShieldExclamationIcon },
  retention: AuditRetentionPanel,
  routes: [
    {
      path: 'admin/audit',
      element: <AuditLogRoute />,
    },
  ],
}
