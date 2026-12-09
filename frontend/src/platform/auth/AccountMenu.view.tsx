import {
  ArrowRightStartOnRectangleIcon,
  ComputerDesktopIcon,
  KeyIcon,
  LifebuoyIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline'

import { HELP_TEXT } from '@/platform/help/help.messages'
import { SESSIONS_TEXT } from '@/platform/sessions/sessions.messages'
import { Dropdown, initials } from '@/platform/ui'
import { useWhatsNew } from '@/platform/whatsnew/whatsnew.hook'
import { WHATS_NEW_TEXT } from '@/platform/whatsnew/whatsnew.messages'

import { useAuth, useCurrentUser } from './auth.hook'

/**
 * Top-bar account menu; the trigger's accessible name is the user's display name. A dot marks
 * release notes not yet seen for this version; the menu item says "New" in words.
 */
export function AccountMenu({ version }: { version?: string }) {
  const user = useCurrentUser()
  const { signOut } = useAuth()
  const { unseen } = useWhatsNew(version)
  return (
    <Dropdown
      variant="ghost"
      className="gap-2 px-1.5 text-fg sm:pr-2.5"
      trigger={
        <>
          <span
            aria-hidden="true"
            className="relative flex size-7 items-center justify-center rounded-full border border-border bg-surface-muted text-[0.7rem] font-semibold text-fg"
          >
            {initials(user.displayName)}
            {unseen && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-gold-400 ring-2 ring-secondary-900" />}
          </span>
          <span className="sr-only max-w-48 truncate text-sm font-medium sm:not-sr-only">{user.displayName}</span>
        </>
      }
      items={[
        { label: 'Change password', to: '/account/password', icon: KeyIcon },
        { label: SESSIONS_TEXT.menuItem, to: '/account/sessions', icon: ComputerDesktopIcon },
        { separator: true },
        {
          label: WHATS_NEW_TEXT.menuItem,
          to: '/whats-new',
          icon: SparklesIcon,
          badge: unseen ? WHATS_NEW_TEXT.newBadge : undefined,
        },
        { label: HELP_TEXT.menuItem, to: '/help', icon: LifebuoyIcon },
        { separator: true },
        { label: 'Sign out', onSelect: () => void signOut(), icon: ArrowRightStartOnRectangleIcon },
      ]}
    />
  )
}
