# Andromeda API contract

Shared conventions every endpoint follows. Endpoint details live in the generated OpenAPI schema
([backend/openapi.json](backend/openapi.json)); the frontend's types are generated from it.
Owners: `architect` and `backend-developer`.

Status: **pre-alpha**. Sections marked *planned* are intended but not yet implemented.

## 1. Base path and versioning

- All JSON endpoints live under `/api/v1`. Interactive docs: `/api/v1/docs` (disabled in
  production). Schema: `/api/v1/openapi.json`.
- Additive changes (new endpoints, new optional fields) stay in `v1`. Removing or renaming a field,
  or changing its meaning, is breaking and needs an ADR and a migration path.

## 2. JSON casing

Python uses `snake_case`; JSON on the wire uses `camelCase` (`shortName`, `errorCode`,
`requestId`). API schemas inherit `ApiModel`, which applies this automatically.

## 3. Success envelope

```json
{ "status": "success", "code": 200, "message": "Application metadata", "data": { } }
```

`code` mirrors the HTTP status. `data` is typed per endpoint. Binary downloads are the only
exception and must be documented on the endpoint.

## 4. Error envelope

```json
{
  "status": "error",
  "code": 422,
  "message": "The request is invalid",
  "error": {
    "type": "ValidationError",
    "title": "Unprocessable Content",
    "errorCode": "VALIDATION_FAILED",
    "details": [{ "loc": ["query", "value"], "msg": "...", "type": "int_parsing" }]
  },
  "requestId": "4f1c..."
}
```

- `code` is **always** the numeric HTTP status. The frontend branches on `error.errorCode`, a
  stable machine string. (Deliberate divergence from DIANA, where `code` was sometimes a string.)
- Messages are safe for users: no stack traces, SQL, internal details or echoed input values.
- Validation `details` never include the submitted value.
- Unhandled errors return 500 with a generic message; details go to the server log with the
  request ID.

Platform error codes: `VALIDATION_FAILED`, `HTTP_ERROR`, `INTERNAL_ERROR`, `NOT_READY`, plus the
authentication codes in §7. Modules and features define their own codes in their constants modules.

## 5. Request IDs and headers

- Every response carries `X-Request-ID`. A client-supplied value matching `[A-Za-z0-9._-]{1,64}` is
  reused; anything else is replaced with a generated ID. Error bodies repeat it as `requestId`.
- Every response carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer` and `Cross-Origin-Opener-Policy: same-origin`.

## 6. Platform endpoints

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/v1/health/live` | public | Process is running |
| `GET /api/v1/health/ready` | public | Dependencies (database) reachable; 503 `NOT_READY` otherwise |
| `GET /api/v1/meta` | public | App name, short name, app `version`, template `platformVersion`, enabled module names, and the CSRF cookie and header names (`auth`) |
| `GET /api/v1/dashboard` | signed in (password changed) | Home page stat cards for this user: `data.cards` |

The frontend composes navigation and routes from `meta.modules`. Hiding UI is convenience only:
a disabled module registers no backend routes.

Each dashboard card has `key` (stable; the frontend may pick an icon by it), `label`, `value`
(integer), `tone` (`neutral`, `info`, `success`, `warning`, `danger`), and optional
`description` and `href` (a frontend route). Cards are already filtered by role.
- **Platform cards, for `ADMIN` and above:** `accounts`, `active_sessions`, `locked_accounts` and
  `password_change_pending`. For `ADMIN` they count only `USER` accounts, the same scope as the
  user list.
- **Module cards:** enabled modules add their own: `failed_sign_ins_24h` (audit) and
  `email_failed` (email).
- **Other users:** a `USER` currently gets an empty list.
- **Extending:** app features add cards with `Registrar.add_dashboard_cards`.

## 7. Authentication and CSRF

Local accounts with Argon2id password hashes. Accounts are created by administrators; the first
`SUPER_ADMIN` comes from the CLI (`uv run python -m app.manage create-superadmin`). External login
providers (Keycloak, LDAP) are planned as optional modules.

### Endpoints

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/v1/auth/login` | public | `{username, password}`; sets the session cookies and returns the current user |
| `POST /api/v1/auth/refresh` | refresh cookie + CSRF | Rotates the refresh token and issues a new access token |
| `POST /api/v1/auth/logout` | public, idempotent | Revokes the session (CSRF checked when a session exists) and clears cookies |
| `GET /api/v1/auth/me` | signed in | Current user; allowed while a password change is pending |
| `POST /api/v1/auth/password` | signed in + CSRF | `{currentPassword, newPassword}`; signs out the user's other sessions |
| `GET /api/v1/admin/users` | `ADMIN` or `SUPER_ADMIN` | Paginated account list; optional `search` matches username, display name or email |
| `POST /api/v1/admin/users` | `ADMIN` or `SUPER_ADMIN` + CSRF | Create an active account with a temporary password and forced change; returns 201 |
| `PATCH /api/v1/admin/users/{user_id}` | `ADMIN` or `SUPER_ADMIN` + CSRF | Update display name, email, role and/or active state |
| `POST /api/v1/admin/users/{user_id}/unlock` | `ADMIN` or `SUPER_ADMIN` + CSRF | Clear the login lock and failure count |
| `POST /api/v1/admin/users/{user_id}/reset-password` | `ADMIN` or `SUPER_ADMIN` + CSRF | Set a temporary password, force a change and revoke all the user's sessions |

Usernames are trimmed and case-insensitive. The current user is
`{id, username, displayName, email, role, mustChangePassword}`.

Administrators may manage `USER` accounts only; their list contains only those accounts. A request
for an account outside that scope returns the same 404 as an unknown account. `SUPER_ADMIN` may
manage every role and creates `USER` by default unless a role is specified. Only a
`SUPER_ADMIN` can create or assign `ADMIN` and `SUPER_ADMIN`. Usernames cannot be changed through
this API. There is no account-delete endpoint.

The create and reset requests include `temporaryPassword`; it is never returned or logged. The
password must satisfy `AUTH_PASSWORD_MIN_LENGTH`. A created or reset account must change it at its
next sign-in. Reset also clears lockout state and revokes every existing session. Deactivation
revokes every session; role changes are effective on the next authenticated request. Unlock is
idempotent.

The final active `SUPER_ADMIN` cannot be demoted or deactivated. Updates, unlocks and password resets
use an immediate write transaction on SQLite. On databases with row locks, they lock the affected
account and, before a `SUPER_ADMIN` changes a role or status, the active super-admin accounts.
SQLite concurrency is tested; validate locking against Oracle before relying on it in production.

Successful administrative changes emit structured application log events with actor and target
IDs. This is not a durable audit-log facility; a platform audit module remains future work.
The basic management screen is at `/admin/users`. Its role-aware navigation and controls are for
convenience only; the API enforces the authorization rules above.

### Cookies

Names are prefixed with the app's short name (`{shortName}_access`, `_refresh`, `_csrf`), so apps
sharing a host stay isolated. All are `Secure`, `SameSite=Strict`, `Path=/`, and live as long as
the absolute session lifetime.

| Cookie | HttpOnly | Content |
| --- | --- | --- |
| `_access` | yes | Signed JWT (HS256), valid `AUTH_ACCESS_TOKEN_MINUTES` (15) |
| `_refresh` | yes | Opaque token, stored only as a SHA-256 hash; rotated on every refresh |
| `_csrf` | **no** | Session-bound token the frontend copies into the CSRF header |

`Secure` cookies need HTTPS; browsers make an exception for `http://localhost`, so local
development works with the defaults. For other plain-HTTP hosts set `AUTH_COOKIE_SECURE=false`;
never in production.

The access token is checked against the session and user on every request, so sign-out,
deactivation, role changes and password changes take effect immediately.

### CSRF

Every `POST`, `PUT`, `PATCH` and `DELETE` to an authenticated route must send the `_csrf` cookie
value in the `X-CSRF-Token` header. `GET /api/v1/meta` returns both names as
`auth.csrfCookie` and `auth.csrfHeader`; clients must read them from there. Public routes must not
change user state. Login relies on the JSON body plus `SameSite=Strict`.

### Sessions and refresh

- Idle timeout `AUTH_SESSION_IDLE_MINUTES` (480) is measured from the last refresh; absolute
  lifetime `AUTH_SESSION_ABSOLUTE_HOURS` (168) from login. Neither is extended by normal requests.
- On `401 ACCESS_TOKEN_EXPIRED` the client calls `/auth/refresh` once (single-flight across
  concurrent requests) and retries the original request. Any other 401 means "sign in again".
- Concurrent refreshes from several tabs are safe: a refresh token replaced within the last
  `AUTH_REFRESH_GRACE_SECONDS` (30) returns 200 with message *Session was already refreshed* and no
  cookies, because the browser already holds the new ones. Reuse after the grace period is treated
  as theft: the whole session is revoked.

### Lockout

`AUTH_LOCKOUT_THRESHOLD` (5) consecutive failures lock the account for `AUTH_LOCKOUT_MINUTES` (15);
`0` disables lockout. A successful sign-in resets the count. Unknown users, wrong passwords and
inactive accounts return the same 401 with comparable timing. Admin unlock arrives with the
user-management API. Per-IP rate limiting is **not implemented**; put it in front of the app
(reverse proxy) until it is.

### Status and error codes

| Status | `errorCode` | Meaning |
| --- | --- | --- |
| 401 | `INVALID_CREDENTIALS` | Sign-in failed |
| 401 | `NOT_AUTHENTICATED` | No, invalid or revoked session |
| 401 | `ACCESS_TOKEN_EXPIRED` | Call `/auth/refresh`, then retry |
| 401 | `SESSION_EXPIRED` | Idle or absolute limit reached; sign in again |
| 403 | `FORBIDDEN` | Role too low |
| 403 | `CSRF_FAILED` | Missing or wrong CSRF header |
| 403 | `PASSWORD_CHANGE_REQUIRED` | Only `/auth/me`, `/auth/password` and `/auth/logout` are allowed |
| 423 | `ACCOUNT_LOCKED` | Temporarily locked |
| 400 | `WRONG_CURRENT_PASSWORD`, `PASSWORD_POLICY` | Password change rejected |
| 404 | `USER_NOT_FOUND` | Unknown or out-of-scope account |
| 409 | `USERNAME_EXISTS` | Username is already in use |
| 409 | `LAST_SUPER_ADMIN` | Change would leave no active `SUPER_ADMIN` |

### Roles

`SUPER_ADMIN` > `ADMIN` > `USER`. Routes declare a minimum with `require_role(Role.ADMIN)`; any
other route uses `CurrentUser`. A test fails if an API route outside the documented public list
does not depend on authentication.

## 8. Pagination

The user list uses page-number pagination:

```text
GET /api/v1/admin/users?page=1&pageSize=25&search=alice
```

`page` defaults to 1 and is bounded to 1–10,000. `pageSize` defaults to 25 and is bounded to
1–100. `search` is optional and limited to 100 characters. Results have a stable ordering by
`createdAt` descending and `id` descending. A page beyond the last page returns an empty `items`
array with the requested `page` and the actual `total`/`totalPages`; an empty result has
`totalPages: 0`.

The standard success envelope's `data` contains:

```json
{
  "items": [],
  "page": 1,
  "pageSize": 25,
  "total": 0,
  "totalPages": 0
}
```

Each item exposes account identity, role, active and forced-password-change flags, lock expiry,
last sign-in and creation time. Password hashes, refresh tokens and failed-login counters are never
included.

## 9. Optional module endpoints

Module routes exist only when the module is enabled through `APP_MODULES`; otherwise they return
404. `openapi.json` is exported with **every catalog module enabled**, so generated frontend types
cover all module APIs; the frontend shows a module only when `/api/v1/meta` lists it.

### Audit log (`audit`)

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/audit/events` | `ADMIN` or `SUPER_ADMIN` | Paginated trail, newest first (`occurredAt`, then `id`, descending) |
| `GET /api/v1/audit/actions` | `ADMIN` or `SUPER_ADMIN` | Distinct recorded action names, for filters |

`/audit/events` uses the pagination shape of section 8 with optional filters: `action` (exact),
`outcome` (`success` or `failure`), `actor` (case-insensitive part of the username), `targetType`,
`targetId` (exact), `since` (inclusive) and `until` (exclusive) as ISO-8601 date-times. `since` not
earlier than `until` returns 400 `AUDIT_INVALID_RANGE`. Each item has `id`, `occurredAt`, `action`,
`outcome`, `actorId`, `actorUsername`, `targetType`, `targetId`, `requestId`, `clientIp` and
`details` (an object of string, number, boolean or null values, or `{"raw": ...}` if clipped).
There is no write endpoint: events are recorded by the server in the same transaction as the
change they describe.

Platform action names are stable: `auth.login` (success or failure, with `reason`),
`auth.logout`, `auth.account_locked`, `auth.refresh_reuse`, `auth.password_changed`,
`users.create`, `users.update` (details `fields`, `role`, `is_active`; detail keys are not
camel-cased), `users.unlock` and `users.password_reset`; user events also carry the target's
`username`. Failed sign-ins for unknown accounts store the attempted username in `details`.

### Email (`email`)

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/email/test` | `ADMIN` or `SUPER_ADMIN` + CSRF | Queue a test email to `{"to": "address"}`; returns 202 with `data: null` |
| `GET /api/v1/email/outbox` | `ADMIN` or `SUPER_ADMIN` | Paginated outbox (section 8 shape), newest first; optional `status` (`pending`, `sent`, `failed`) |
| `POST /api/v1/email/outbox/{email_id}/retry` | `ADMIN` or `SUPER_ADMIN` + CSRF | Requeue a `failed` message (attempts reset); 409 `EMAIL_NOT_FAILED` otherwise, 404 `EMAIL_NOT_FOUND` if missing |

Outbox items have `id`, `createdAt`, `recipients` (array), `subject`, `status`, `attempts`,
`nextAttemptAt`, `sentAt` and `lastError`. Message bodies are not returned. An invalid `to`
address is a 422 validation error; a message the server's own checks reject is 400
`EMAIL_INVALID_MESSAGE`. Audit actions: `email.test` and `email.retry`.

## 10. Changing the contract

1. Change backend schemas/routes and tests.
2. `backend`: `uv run python -m app.openapi_export`.
3. `frontend`: `npm run gen:api`, fix type errors, update tests.
4. Update this file if a shared convention changed.

CI fails if `openapi.json` or the generated frontend types are stale.
