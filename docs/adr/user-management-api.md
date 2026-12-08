# User-management API

- Status: Accepted
- Date: 2026-11-19

## Context

The platform needs a bounded way for administrators to create and maintain local accounts without
exposing password hashes or weakening the existing session and role checks. Account creation is
admin-only; password delivery and optional email providers are not part of this phase.

## Decisions

- Use page-number pagination (`page`, `pageSize`) with a stable newest-first ordering, exact total
  count, bounded page size (100) and optional substring search. This is straightforward for the
  expected internal account lists; cursor pagination can be reconsidered if measured scale requires
  it.
- `ADMIN` can see and manage `USER` accounts only. `SUPER_ADMIN` can manage all roles. An
  out-of-scope account ID returns the same 404 as an unknown ID.
- A new account starts active and must change its admin-supplied temporary password at first
  sign-in. Password reset uses the same temporary-password flow and revokes all existing sessions.
  The admin-facing API never returns the temporary password.
- Deactivation revokes all of the account's sessions. Unlock clears the failure count and lock
  expiry. Role changes are effective on the next authenticated request.
- The final active `SUPER_ADMIN` cannot be demoted or deactivated. Mutations of existing accounts
  serialize their account checks: SQLite acquires a write transaction before reading, while
  row-locking databases lock active super-admin accounts before the target when needed.
- Account deletion is out of scope. The follow-on user-management screen uses these APIs with the
  same role scopes; client-side navigation is only a convenience, not authorization.

## Consequences

- All write endpoints require an authenticated administrator and the existing CSRF token.
- The account list omits password hashes and failed-login counters.
- The list's exact count has a cost proportional to the database's matching rows; retain the
  page-size bound and revisit only with measured evidence.
- Successful administrative mutations emit structured application log events, but do not claim a
  durable audit trail; that remains a separate platform capability.
- SQLite concurrency is tested on an isolated database. The super-admin lock query is checked
  against the Oracle SQL dialect, but a real Oracle concurrency test remains necessary before
  claiming the guarantee for production.
