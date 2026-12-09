// Starts the backend serving a fresh frontend build on a new SQLite database, with its log file in
// the same temporary folder, for Playwright.
// Synthetic credentials only.
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import settings from '../settings.json' with { type: 'json' }

const PORT = String(settings.port)

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..')
const backend = join(root, 'backend')
const frontend = join(root, 'frontend')
const dist = join(frontend, 'dist')

function run(command, args, options) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options })
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with exit code ${result.status}`)
  }
}

// npm is a .cmd script on Windows, so it needs a shell; a fixed string avoids passing arguments.
// What's new is built from the test fixture (several releases), since the template's own app
// changelog is empty; the empty state is covered by the frontend unit tests.
const build = spawnSync('npm run build', {
  cwd: frontend,
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, APP_CHANGELOG_FILE: 'src/test/fixtures/CHANGELOG.fixture.md' },
})
if (build.status !== 0) throw new Error(`Frontend build failed with exit code ${build.status}`)

// Playwright stops this script abruptly, so earlier runs' databases are removed here instead.
for (const entry of readdirSync(tmpdir())) {
  if (entry.startsWith('andromeda-e2e-')) {
    try {
      rmSync(join(tmpdir(), entry), { recursive: true, force: true })
    } catch {
      // Still in use by another run; leave it.
    }
  }
}
const workDir = mkdtempSync(join(tmpdir(), 'andromeda-e2e-'))
const env = {
  ...process.env,
  APP_ENVIRONMENT: 'development',
  APP_DATABASE_URL: `sqlite:///${join(workDir, 'app.db').replaceAll('\\', '/')}`,
  APP_STATIC_DIR: dist,
  APP_MODULES: 'audit,email',
  APP_LOG_JSON: 'false',
  // The log file System health → Logs reads (always JSON lines), in the run's temporary folder.
  APP_LOG_DIR: join(workDir, 'logs'),
  AUTH_SECRET_KEY: 'e2e-secret-key-that-is-long-enough-0123456789',
  // Plain HTTP on loopback in tests; real deployments keep secure cookies behind HTTPS.
  AUTH_COOKIE_SECURE: 'false',
  // Nothing listens on port 9, so every delivery fails at once and the retry path is testable.
  EMAIL_SMTP_HOST: '127.0.0.1',
  EMAIL_SMTP_PORT: '9',
  EMAIL_SMTP_SECURITY: 'none',
  EMAIL_FROM_ADDRESS: 'app@example.test',
  EMAIL_MAX_ATTEMPTS: '1',
  EMAIL_POLL_SECONDS: '1',
  EMAIL_TIMEOUT_SECONDS: '2',
  // The monitor's shortest interval, so the unreachable mail server above opens a real alert
  // (a "dependency" warning) within seconds for the System health → Alerts test.
  APP_MONITOR_INTERVAL_SECONDS: '5',
  // The suite signs in many times a minute from one address; production keeps the defaults.
  APP_RATE_LIMIT_PER_MINUTE: '1000',
  AUTH_LOGIN_RATE_PER_MINUTE: '100',
  AUTH_LOGIN_USER_RATE_PER_MINUTE: '100',
}

run('uv', ['run', 'alembic', 'upgrade', 'head'], { cwd: backend, env })
run(
  'uv',
  ['run', 'python', '-m', 'app.manage', 'create-superadmin', '--username', settings.admin.username, '--password-stdin'],
  { cwd: backend, env, input: `${settings.admin.password}\n`, stdio: ['pipe', 'inherit', 'inherit'] },
)

const server = spawn(
  'uv',
  ['run', 'uvicorn', 'app.main:create_app', '--factory', '--host', '127.0.0.1', '--port', PORT],
  { cwd: backend, env, stdio: 'inherit' },
)

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.kill()
  })
}
server.on('exit', (code) => {
  rmSync(workDir, { recursive: true, force: true })
  process.exit(code ?? 0)
})
