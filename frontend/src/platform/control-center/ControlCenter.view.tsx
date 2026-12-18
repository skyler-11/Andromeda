import { Outlet, useLocation } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { hasRole } from '@/platform/auth/roles'
import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { navItemFor } from '@/platform/layout/nav'
import type { NavItem } from '@/platform/registry/registry'
import { CONTROL_CENTER_TEXT as TEXT } from './controlCenter.messages'
import './controlCenter.css'

type Props = { sections: readonly NavItem[] }

export function ControlCenter({ sections }: Props) {
  const user = useCurrentUser()
  const { pathname } = useLocation()
  useDocumentTitle(hasRole(user.role, 'ADMIN') ? navItemFor(sections, pathname)?.label ?? TEXT.title : null)

  return <Outlet />
}
