# Team lessons

Do's and don'ts learned from building and operating real apps. Every agent reads the
**All roles** section and its own role section before starting work.

## How this file learns

- Add a lesson only from evidence: a failed check, a found defect, a review finding, an incident,
  or a measured result. Opinions belong in skills or ADRs, not here.
- Tag each lesson `[VERIFIED]` (observed, tested or fixed) or `[ADVISORY]` (recommended, not yet
  proven here), and cite its source: a commit, test, ADR, report or reference document.
- Generalize: no app domain rules, people, hostnames, credentials or production details.
- Agents propose new lessons in their task report under **Lessons**; the architect (or the
  developer) adds accepted ones here. Edit or remove a lesson when newer evidence contradicts it.
- If a lesson becomes a hard rule, move it into the relevant skill and delete it here.
- Keep it short. Prefer the highest-value lessons over completeness.

Sources prefixed `DIANA:` are paths inside the read-only DIANA reference repository.

## All roles

- DO: Separate verified facts, open questions and assumptions in plans and handoffs. —
  [VERIFIED] DIANA: `docs/history/INTEGRATION_HANDOFF.md` §11
- DON'T: Report work as done or verified because code was inspected or a recommendation was
  written; run it, or label it pending/advisory. — [VERIFIED] DIANA:
  `docs/IT_SECURITY_TESTING_REPORT_2026-11-10.md` §1, `docs/history/TEST_REPORT.md` §-2.2
- DON'T: Let a green test suite imply that untested database, deployment or security conditions
  are safe; state what each environment cannot prove. — [VERIFIED] DIANA:
  `docs/IT_SECURITY_TESTING_REPORT_2026-11-10.md` §1
- DO: Treat older documentation as possibly drifted; verify against code, contract and tests. —
  [VERIFIED] DIANA: `docs/history/DOCS_HANDOFF.md` (gaps/contradictions)

## architect

- DO: Fix API, data, auth, error and deployment contracts before parallel implementation; seam
  mismatches otherwise surface late. — [VERIFIED] DIANA: `docs/history/TEST_REPORT.md` §5
- DO: Give each brief a scope fence, owned files, verification commands, expected outcome and an
  escalation path. — [VERIFIED] DIANA: `docs/history/TEST_RUN_BRIEF.md` §2
- DON'T: Treat SQLite or local checks as proof of production-database behavior. — [VERIFIED]
  DIANA: `docs/history/RESILIENCE_REPORT.md` §6
- DO: Make release gates and their evidence limits explicit. — [VERIFIED] DIANA:
  `docs/IT_SECURITY_TESTING_REPORT_2026-11-10.md` §1

## ui-ux-designer

- Check that narrow-screen row actions fit inside the visible table frame, not just that the
  button exists. — [VERIFIED] `8f5138c`, `e2e/tests/design.spec.ts` (narrow screens)

## anti-pattern-auditor

- Apply the QA lesson below about keeping the platform independent of the removable example.

## performance-engineer

- Apply the resilience-engineer lesson below on separating request phases and the limits of
  local measurements.

## backend-developer

- DO: Keep blocking database work off the async event loop; with a sync driver, use sync routes or
  a deliberate bridge with bounded worker capacity. — [VERIFIED] DIANA:
  `docs/history/DIANA v1.1.0 - Logs.md` (health check / thick mode)
- DON'T: Reveal whether an out-of-scope account ID exists when the caller has no authority over it;
  return the same not-found response as for an unknown account. — [VERIFIED] Andromeda:
  `backend/tests/integration/test_user_management.py::test_missing_or_out_of_scope_user_is_not_exposed`
- DON'T: Await slow external delivery (e.g. email) on a user-facing write path without measuring it
  and defining failure semantics. — [VERIFIED] DIANA: `docs/PERFORMANCE_AUDIT_2026-11-09.md` §1
- DO: Use atomic database coordination for cross-process exclusion; an in-process cooldown is not a
  distributed lock. — [VERIFIED] DIANA: `docs/history/RESILIENCE_REPORT.md` §0.3
- DO: Test transaction rollback when a downstream step fails, not only success. — [VERIFIED] DIANA:
  `docs/history/INTEGRATION_HANDOFF.md` §6
- DO: Test startup configuration parsing for unset, blank, malformed and valid values. —
  [VERIFIED] DIANA: `docs/history/DEVOPS_HANDOFF.md` §5

## database-engineer

- DO: Verify dialect semantics directly; Oracle treats `''` as `NULL`, SQLite does not. Write
  portable predicates. — [VERIFIED] DIANA: `docs/history/ORACLE_DIALECT_NOTES.md` §1
- DON'T: Assume SQLite tests validate Oracle locking, nulls, triggers or serialization. —
  [VERIFIED] DIANA: `docs/history/ORACLE_DIALECT_NOTES.md` (needs a writable Oracle instance)
- DON'T: Rely on `SELECT FOR UPDATE` to serialize SQLite writes; acquire a write transaction before
  reading the protected state. — [VERIFIED] Andromeda:
  `backend/tests/integration/test_user_management.py::test_concurrent_super_admin_demotions_preserve_one_active_account`
- DO: Check string byte limits, identifier case folding, dates and pagination on the target
  database. — [VERIFIED] DIANA: `docs/history/ORACLE_DIALECT_NOTES.md` §8
- DON'T: Treat check-then-insert inside a transaction as race-safe without a lock or unique
  constraint. — [VERIFIED] DIANA: `docs/history/RESILIENCE_REPORT.md` §0.4
- DO: Rehearse migrations against an isolated restore; capture pre-change state and verify
  invariants afterwards. — [VERIFIED] DIANA: `docs/CUTOVER_RUNBOOK.md` §6
- DO: Upgrade the database to head before `alembic revision --autogenerate`; otherwise Alembic
  stops with "Target database is not up to date". — [VERIFIED] Andromeda: `tools/new_app.py`
  (`drop_requests_migration`)

## frontend-developer

- DO: Treat the backend contract as authoritative and verify routes and payload shapes against the
  implementation, not prose. Generated API types enforce this at build time. — [VERIFIED] DIANA:
  `docs/history/FRONTEND_HANDOFF.md` (Phase 5b)
- DO: Refresh cached identity after a self-change or stale-role rejection, and cancel obsolete
  refreshes when sessions change. — [VERIFIED] Andromeda: `frontend/src/app/Users.test.tsx`
  (role-change, sign-out and late-refresh cases)
- DON'T: Duplicate environment-variable fallbacks across components; centralize configuration. —
  [VERIFIED] DIANA: `docs/history/FRONTEND_HANDOFF.md` (M1)
- DO: Run component tests both alone and in the full suite; record timing flakes separately from
  defects. — [VERIFIED] DIANA: `docs/history/FRONTEND_HANDOFF.md` (flaky/quarantined)
- DO: Test session expiry and mid-session permission changes, including long-lived requests. —
  [ADVISORY] DIANA: `docs/history/TEST_REPORT.md` §-2.2

## integration-specialist

- DO: Isolate external-service failures from core behavior; define timeout, retry and failure
  reporting. — [VERIFIED] DIANA: `docs/history/INTEGRATION_HANDOFF.md` §7
- DO: Make test mode fail closed so non-production runs cannot reach real recipients. —
  [VERIFIED] DIANA: `docs/history/INTEGRATION_HANDOFF.md` §5
- DON'T: Replace durable delivery with untracked fire-and-forget work; use an outbox with
  idempotency and retry policy. — [ADVISORY] DIANA: `docs/PERFORMANCE_AUDIT_2026-11-09.md` §1

## qa-tester

- DO: For every changed route cover success, validation, authentication, authorization, response
  shape and request ID, as applicable. — [VERIFIED] DIANA: `docs/history/TEST_REPORT.md` §-2.1
- DO: Add structural tests that fail when a new route lacks required guards. — [VERIFIED] DIANA:
  `docs/history/TEST_REPORT.md` §-2.1
- DO: Execute generators, streams and background paths; inspection is not verification. —
  [VERIFIED] DIANA: `docs/history/TEST_REPORT.md` §-2.2
- DO: Classify failures as test-authoring error, flaky timing or product defect. — [VERIFIED]
  DIANA: `docs/history/FRONTEND_HANDOFF.md` (flaky/quarantined)
- DON'T: Let platform tests depend on the example feature or the app's `CHANGELOG.md`; prove it in
  a clone with the example removed and the changelog emptied. — [VERIFIED] Andromeda:
  `tools/new_app.py` sample-app proof (`test_user_admin_actions.py`, `WhatsNewHelp.test.tsx`)
- DO: Run pytest with `-o addopts=""` when you need the pass/fail count line. — [VERIFIED]
  Andromeda: `backend/pyproject.toml` addopts hide it

## resilience-engineer

- DO: Analyze concurrency across processes and instances; process-local caches and cooldowns are
  not shared safety controls. — [VERIFIED] DIANA: `docs/history/RESILIENCE_REPORT.md` §0.3
- DON'T: Infer production performance from one local run; measure request phases and state limits.
  — [VERIFIED] DIANA: `docs/PERFORMANCE_AUDIT_2026-11-09.md` (scope and evidence limits)
- DO: Test external-service hangs and event-loop responsiveness. — [VERIFIED] DIANA:
  `docs/history/FRONTEND_HANDOFF.md` (flaky/quarantined)

## code-reviewer

- DO: Review the seams between layers and verify handoff claims against code and tests. —
  [VERIFIED] DIANA: `docs/history/FRONTEND_HANDOFF.md` (Phase 5b)
- DO: Distinguish missing coverage from a confirmed defect in the verdict. — [VERIFIED] DIANA:
  `docs/history/TEST_REPORT.md` §-2.2

## security-auditor

- DO: Test authorization under concurrency; time-of-check/time-of-use races can invalidate a prior
  decision. — [VERIFIED] DIANA: `docs/IT_SECURITY_TESTING_REPORT_2026-11-10.md` §9
- DON'T: Accept weakened CSRF, secure-cookie or TLS settings as a fix for proxy or login-loop
  problems. — [VERIFIED] DIANA: `docs/TROUBLESHOOTING.md` (dependency and configuration faults)
- DO: Verify middleware and protections at the deployed boundary, not only in isolated tests. —
  [ADVISORY] DIANA: `docs/IT_SECURITY_TESTING_REPORT_2026-11-10.md` §6

## devops

- DO: Deploy the locked dependency set that was tested; fail loudly instead of resolving newer
  packages. — [VERIFIED] DIANA: `docs/history/DEVOPS_HANDOFF.md` (Bug 1)
- DO: Run the real build, install and health-check path end to end after deployment changes. —
  [VERIFIED] DIANA: `docs/history/DEVOPS_HANDOFF.md` §5
- DO: Test under the actual service account: identity, architecture, client libraries and proxy. —
  [VERIFIED] DIANA: `docs/TROUBLESHOOTING.md` (service fails but foreground works)
- DON'T: Bind the app server to all interfaces behind a reverse proxy. — [VERIFIED] DIANA:
  `docs/TROUBLESHOOTING.md` (dependency and configuration faults)
- DO: State rollback compatibility; an app rollback is not a database rollback. — [VERIFIED]
  DIANA: `docs/TROUBLESHOOTING.md` (recovery)
- DO: Add a `!` exception when a `.env.*`-style ignore rule would hide a committed, public Vite env
  file. — [VERIFIED] Andromeda: `.gitignore` (`!/frontend/.env`)
- DO: After renaming `origin` to `template`, run `git branch --unset-upstream`, or a plain
  `git push` still targets the template. — [VERIFIED] Andromeda: `tools/new_app.py`
  (`rename_remote`)

## docs-writer

- DO: Mark each claim as verified, recommended, unresolved or out of scope. — [VERIFIED] DIANA:
  `docs/history/DOCS_HANDOFF.md`
- DO: Distinguish process liveness, dependency readiness and end-to-end workflow health in
  troubleshooting guides. — [VERIFIED] DIANA: `docs/TROUBLESHOOTING.md`
- DON'T: Ask operators to send secrets, tokens, cookies or full config files in diagnostics. —
  [VERIFIED] DIANA: `docs/TROUBLESHOOTING.md` (privacy-safe support record)
- DO: Write recovery limits and forbidden shortcuts directly into runbooks. — [VERIFIED] DIANA:
  `docs/CUTOVER_RUNBOOK.md` §7
