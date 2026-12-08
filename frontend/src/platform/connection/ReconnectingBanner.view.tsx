import { Spinner } from '@/platform/ui'

import { useReconnecting } from './connection.hook'
import { CONNECTION_TEXT } from './connection.messages'

/** Non-blocking notice at the top of the screen while the server is unreachable. */
export function ReconnectingBanner() {
  const reconnecting = useReconnecting()
  return (
    // The live region is always present so the change is announced.
    <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-[70] flex justify-center px-4">
      {reconnecting && (
        <div className="pointer-events-auto flex max-w-xl animate-pop-in items-start gap-3 rounded-xl border border-warning-soft-border bg-warning-soft px-4 py-2.5 text-sm text-warning-soft-fg elevate-xl">
          <Spinner size="sm" label={null} className="mt-0.5" />
          <p>
            <span className="font-semibold">{CONNECTION_TEXT.reconnecting}</span> {CONNECTION_TEXT.detail}
          </p>
        </div>
      )}
    </div>
  )
}
