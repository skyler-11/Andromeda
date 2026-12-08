# Security hardening (step 1)

- Status: Accepted
- Date: 2026-12-08

## Context

A review of the CATHERINE reference template showed request-level defences that Andromeda
lacked: a startup guard, body limits, rate limiting, progressive lockout, CSP, and a safer
replacement for administrator-typed temporary passwords. CATHERINE is Express/Node, so its
*concepts* were reimplemented for FastAPI; no code was copied. Two CATHERINE practices were
deliberately not adopted: password modes other than a slow hash (it offers `plain` and a
reversible `tripledes`), and emailing plaintext temporary passwords.

## Decisions

- **Fail closed at startup.** `check_production_settings` refuses unsafe production settings and
  lists every problem. The deploy scripts already show this as "CONFIGURATION REFUSED".
- **Pure ASGI middleware before routing.**
  - **Order:** request context, then rate limit, then size limits.
  - **Size limits:** bodies without a declared length are buffered up to the limit before
    FastAPI sees them, because FastAPI turns body-read errors into 400.
- **In-memory rate limiting.**
  - **Store:** a sliding-window approximation with bounded keys (LRU, 10,000) and a thread lock.
    This suits the single Uvicorn worker. More processes would each count separately; use a
    shared store or the proxy then.
  - **Sign-in:** limited per client and per username *within a client network*, so one account
    can't be guessed quickly from one place, nor many accounts from one place, and guessing from
    elsewhere cannot rate-limit the owner. IPv6 clients are grouped by /64, since one host
    usually owns the whole prefix.
  - **Eviction:** when the key table is full, keys at their limit are skipped, so flooding new
    addresses cannot reset a blocked client.
  - **Health:** only liveness is exempt; readiness queries the database.
- **Lockout per username + network (IPv4 /24, IPv6 /64), stored in the database.**
  - It survives restarts.
  - A remote attacker cannot lock the user out of their own office.
  - Unknown names follow the same path, so behaviour reveals nothing. The administrator lock is
    a per-username row (network `*`) checked before the user lookup, so it exists, and looks the
    same, for names that have no account.
  - Failures are counted with atomic `UPDATE … RETURNING`, so simultaneous attempts cannot skip
    the threshold or start two cycles.
  - Durations double to a ceiling.
  - After N cycles the *username* requires an administrator. This was chosen by the user,
    accepting that a persistent attacker on one network can force an administrator unlock; every
    lock is audited, and `python -m app.manage unlock --username <name>` recovers when every
    administrator is locked out.
- **Input:** names and email addresses refuse control characters, since they reach emails, logs
  and the audit trail.
- **CSP strict by default.** `script-src 'self'; style-src 'self'` with no `unsafe-inline`. React
  style props use the CSSOM, which CSP does not restrict. The Playwright suite fails on any CSP
  violation, so frontend regressions are caught. HSTS is sent in production.
- **Set-password links instead of temporary passwords, when email is available.**
  - **Token handling:** a 256-bit token in the URL fragment, stored as SHA-256, single use, 24 h.
    Issuing a new link revokes older ones.
  - **Set-password links:** completing a link revokes sessions and clears locks. Unused links are
    cancelled when a new one is sent, when a temporary password is set, when the email, role or
    active state changes, and when the user changes their own password.
  - **Reset by link:** keeps the old password until the link is used, so a reset cannot lock out
    a user who simply forgot.
  - **Fallback:** temporary passwords remain the fallback when email is off.

## Consequences and limits

- **Proxy and client IP:**
  - The client IP comes from Uvicorn's trusted-proxy handling: `X-Forwarded-For` from
    127.0.0.1, which is IIS.
  - ARR must forward the client address. If it does not, every user shares one network bucket and
    rate limit. Verify on the test server.
- **Shared offices:** many users behind one NAT share the per-client limits. Raise
  `APP_RATE_LIMIT_PER_MINUTE` / `AUTH_LOGIN_RATE_PER_MINUTE` if needed.
- **Restarts:** rate-limit state resets on restart; lockout state does not.
- **SQLite migration:** the migration drops `failed_login_count` (SQLite batch copy). Back up
  before upgrading, as the deploy scripts do.
