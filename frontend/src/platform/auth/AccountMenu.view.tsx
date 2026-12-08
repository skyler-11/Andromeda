import { ArrowRightStartOnRectangleIcon, KeyIcon } from '@heroicons/react/24/outline'

import { Dropdown } from '@/platform/ui'

import { useAuth, useCurrentUser } from './auth.hook'

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

/** Top-bar account menu; the trigger's accessible name is the user's display name. */
export function AccountMenu() {
  const user = useCurrentUser()
  const { signOut } = useAuth()
  return (
    <Dropdown
      className="px-2"
      trigger={
        <>
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-full bg-action-alt text-xs font-semibold text-on-action-alt"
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
