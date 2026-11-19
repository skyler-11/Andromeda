type HomeProps = {
  appName: string
  modules: string[]
}

export function Home({ appName, modules }: HomeProps) {
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold">{appName}</h1>
      <p className="text-slate-600">
        {modules.length > 0 ? `Enabled modules: ${modules.join(', ')}` : 'No optional modules are enabled.'}
      </p>
    </section>
  )
}

export function NotFound() {
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-slate-600">The page you requested does not exist.</p>
    </section>
  )
}

export function Loading() {
  return (
    <p role="status" className="p-8 text-slate-600">
      Loading…
    </p>
  )
}

export function StartupError({ message }: { message: string }) {
  return (
    <div role="alert" className="m-8 rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
      <p className="font-semibold">The application could not start.</p>
      <p className="text-sm">{message}</p>
    </div>
  )
}
