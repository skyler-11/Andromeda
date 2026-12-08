import { Alert } from '@/platform/ui'

/** Error from the last submit; announced immediately. */
export function FormError({ message }: { message: string | undefined }) {
  if (!message) return null
  return (
    <Alert tone="danger" role="alert">
      {message}
    </Alert>
  )
}
