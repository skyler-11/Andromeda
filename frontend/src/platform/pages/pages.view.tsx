import { Alert, Spinner } from '@/platform/ui'

export function Loading() {
  return (
    <p role="status" className="flex items-center gap-3 p-8 text-fg-muted">
      <Spinner label={null} />
      Loading…
    </p>
  )
}

export function StartupError({ message }: { message: string }) {
  return (
    <div className="p-8">
      <Alert tone="danger" role="alert" title="The application could not start.">
        {message}
      </Alert>
    </div>
  )
}
