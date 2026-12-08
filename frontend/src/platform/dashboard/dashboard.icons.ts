import {
  ChartBarIcon,
  ComputerDesktopIcon,
  KeyIcon,
  LockClosedIcon,
  UsersIcon,
} from '@heroicons/react/24/outline'

import type { IconComponent } from '@/platform/ui/icon'

/** Icons for the platform's own stat cards. Modules add theirs through `dashboardIcons`. */
export const PLATFORM_DASHBOARD_ICONS: Record<string, IconComponent> = {
  accounts: UsersIcon,
  active_sessions: ComputerDesktopIcon,
  locked_accounts: LockClosedIcon,
  password_change_pending: KeyIcon,
}

/** Used for cards whose key has no registered icon, e.g. a feature added a card but no icon. */
export const FALLBACK_DASHBOARD_ICON: IconComponent = ChartBarIcon
