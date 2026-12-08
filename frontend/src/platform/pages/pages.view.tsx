import { PuzzlePieceIcon } from '@heroicons/react/24/outline'

import { Alert, Card, CardBody, EmptyState, PageHeader, Spinner } from '@/platform/ui'

type HomeProps = {
  appName: string
  modules: string[]
}

export function Home({ appName, modules }: HomeProps) {
  return (
    <div className="space-y-6">
      <PageHeader title={appName} />
      <Card>
        {modules.length > 0 ? (
          <CardBody>
            <p className="text-fg-muted">{`Enabled modules: ${modules.join(', ')}`}</p>
          </CardBody>
        ) : (
          <EmptyState icon={PuzzlePieceIcon} title="No optional modules are enabled." />
        )}
      </Card>
    </div>
  )
}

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
