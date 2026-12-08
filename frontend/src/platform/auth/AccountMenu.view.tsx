import { ArrowRightStartOnRectangleIcon, KeyIcon } from '@heroicons/react/24/outline'

import { Dropdown, initials } from '@/platform/ui'

import { useAuth, useCurrentUser } from './auth.hook'

/** Top-bar account menu; the trigger's accessible name is the user's display name. */
export function AccountMenu() {
  const user = useCurrentUser()
  const { signOut } = useAuth()
  return (
    <Dropdown
      variant="inverse"
      className="px-1.5 sm:pr-3"
      trigger={
        <>
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-full bg-white/20 text-xs font-semibold ring-1 ring-white/30"
          >
            {initials(user.displayName)}
          </span>
          <span className="sr-only max-w-48 truncate sm:not-sr-only">{user.displayName}</span>
        </>
      }
      items={[
        { label: 'Change password', to: '/account/password', icon: KeyIcon },
        { separator: true },
        { label: 'Sign out', onSelect: () => void signOut(), icon: ArrowRightStartOnRectangleIcon },
      ]}
    />
  )
}
