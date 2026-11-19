import { Link } from 'react-router'

import { useAuth, useCurrentUser } from './auth.hook'

export function AccountMenu() {
  const user = useCurrentUser()
  const { signOut } = useAuth()
  return (
    <div className="ml-auto flex items-center gap-3 text-sm">
      <Link to="/account/password" className="text-slate-600 hover:text-slate-900">
        {user.displayName}
      </Link>
      <button
        type="button"
        onClick={() => void signOut()}
        className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
      >
        Sign out
      </button>
    </div>
  )
}
