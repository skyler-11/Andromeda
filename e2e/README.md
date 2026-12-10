# End-to-end tests

Playwright drives Chromium against the **built frontend served by the real backend**, which is
the same one-process setup as the Windows deployment, on a fresh SQLite database with the `audit`
and `email` modules enabled.

```bash
cd e2e
npm ci
npm run install-browsers   # once per machine
npm test                   # builds the frontend, starts the backend on port 8765, runs the tests
npm run typecheck
```

Requirements: `uv` and the backend dependencies (`cd backend && uv sync`), plus the frontend
dependencies (`cd frontend && npm ci`).

- `scripts/start-server.mjs` builds the frontend, creates a temporary database, applies the
  migrations, creates the administrator from `settings.json` and starts Uvicorn. Each run removes
  earlier runs' databases. The build uses the test changelog
  (`frontend/src/test/fixtures/CHANGELOG.fixture.md`, through `APP_CHANGELOG_FILE`), so What's new
  has releases to test.
- `tests/a11y.spec.ts` scans the key pages with axe-core (WCAG 2.0 and 2.1, levels A and AA) in
  the light and the dark theme. A "serious" or "critical" violation fails the test; "minor" and
  "moderate" ones are printed and attached to the report. Run it alone with
  `npx playwright test a11y`. Fix the page rather than the scan: exclude an element only with a
  comment explaining why axe is wrong about it. The Requests pages are skipped once the example
  is removed. Automated rules catch only part of accessibility; keyboard and screen-reader
  behaviour still need the other specs and manual checks.
- `tests/screenshots.spec.ts` takes the design-review screenshots (light and dark, at 1440px,
  1920px and 390px). It is skipped unless `SCREENSHOTS_DIR` names an output folder:
  `$env:SCREENSHOTS_DIR = 'C:\temp\shots'; npx playwright test screenshots`.
- The test server uses plain HTTP with `AUTH_COOKIE_SECURE=false`. Its email settings point at a
  closed local port with one attempt, so the retry path can be tested within seconds; no email is
  ever sent. The monitor runs every 5 seconds, so that unreachable mail server opens a real
  "dependency" alert for the System health tests.
- Tests run one at a time against one shared server. Each test signs in itself and uses unique
  names, so it does not depend on earlier tests.
- Find elements by role and accessible name, as users and screen readers do. A test that cannot
  find an element by name usually points to an accessibility gap.
- On failure, traces and screenshots are kept in `test-results/` (CI uploads the HTML report).
  Open a trace with `npx playwright show-trace <path>/trace.zip`.

All credentials and addresses here are synthetic.
