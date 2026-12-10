# Security policy

This repository is a template (Andromeda) or an app built from it. Each app has an owner who is
responsible for its security. Replace the placeholders below when you create an app.

## Reporting a vulnerability

Report suspected vulnerabilities privately, never in a public issue, pull request or chat:

- **Contact:** `<security contact for this app: owner's team mailbox or ticket queue>`
- **Include:** the affected version (`GET /api/v1/meta` returns `version` and `platformVersion`),
  steps to reproduce, the impact you expect and whether you believe it is being exploited.
- **Do not include** real credentials, personal data or production host names. If a secret was
  exposed, say so and where; the owner rotates it.

The owner acknowledges a report within 3 business days and then follows the triage timelines
below. If the issue is in the template itself rather than in app code, the owner also reports it
to the Andromeda maintainer so every app can be fixed.

## Triage timelines

Severity is the advisory's severity (GitHub Advisory Database or CVSS), adjusted by the owner for
how the app actually uses the affected code. Record the decision in the fix's pull request.

| Severity | Assess within | Fix, mitigate or record an exception within |
| --- | --- | --- |
| Critical | 1 business day | 7 days |
| High | 3 business days | 30 days |
| Medium | 10 business days | 90 days, or the next planned release |
| Low | Next dependency review | When convenient |

"Fix" means a release with the patched dependency or code is deployed, not only merged.

## Dependency audit gate

The `audit` job in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push to
`main`, every pull request, weekly (Monday 03:00 UTC) and on demand. It is a separate job, so a
newly published advisory turns only that check red and the test results stay readable. A red
`audit` check still blocks merging until it is fixed or an exception is recorded.

| What is audited | Tool | Fails on |
| --- | --- | --- |
| Every package pinned in `backend/uv.lock`: all platforms, the `oracle` extra and the `dev` group | `pip-audit` 2.10.1 (PyPI advisory data), via `uvx` | **Any** advisory |
| Every package in `frontend/package-lock.json`, including dev dependencies | `npm audit` | **High** and **critical** |
| Every package in `e2e/package-lock.json` | `npm audit` | **High** and **critical** |

The same gate runs locally from the repository root (needs uv and npm; it reads the lock files and
installs nothing into the project):

```powershell
uv run --no-project python .github/scripts/audit_gate.py python
uv run --no-project python .github/scripts/audit_gate.py npm frontend
uv run --no-project python .github/scripts/audit_gate.py npm e2e
```

Exit code 0 passes, 1 means failing advisories, 2 means the audit could not run (for example no
network) or the exceptions file is invalid. A gate that cannot run fails; it never passes silently.

Why the gate is shaped this way:

- **Python fails on any advisory.** `pip-audit` reports no severity, so it cannot filter for high
  and critical. Failing on everything is stricter than the npm gate; a low-risk Python advisory
  is handled with a short, recorded exception rather than ignored silently.
- **Exactly the lock file.** The Python audit reads `uv.lock` directly and checks those pins
  with `--no-deps --disable-pip`, so nothing is resolved or installed, and Windows-only and
  Linux-only packages are both checked regardless of the machine running it.
- **Frontend dev dependencies are included.** They build the shipped bundle and run on developer
  and CI machines, so a high-severity flaw in them is in scope. Moderate and low npm advisories
  are listed in the job output but do not fail it.
- **`pip-audit` is pinned** in `.github/scripts/audit_gate.py` (`PIP_AUDIT`). Dependabot cannot see
  that pin; update it deliberately.

## Accepted exceptions

When an advisory cannot be fixed in time (no patched release yet, or the upgrade needs planned
work) and the owner has reviewed the risk, record it in
[`.github/audit-exceptions.toml`](.github/audit-exceptions.toml):

```toml
[[exception]]
id = "GHSA-xxxx-xxxx-xxxx"   # the ID the audit printed (GHSA-..., PYSEC-..., CVE-...)
ecosystem = "npm"            # "npm" or "python"
package = "example-package"
reason = "Why the app is not exposed, or what mitigates it, and what blocks the fix."
owner = "who reviews it"
review_by = 2027-03-01       # at most 90 days ahead
```

- Every field is required; the gate refuses the file otherwise.
- `review_by` may be at most 90 days ahead. After that date the exception stops applying and the
  audit fails again: fix the dependency, or re-review and renew it with an updated reason.
- Add the exception in its own pull request so the review is visible, and delete it in the pull
  request that lands the fix.
- An exception covers one advisory ID. If the tool reports the same issue under several IDs (for
  example two `PYSEC` IDs), list each one.
- Exceptions never cover a known-exploited critical issue in code the app runs on a server; fix or
  remove the dependency instead.

## Dependabot

[`.github/dependabot.yml`](.github/dependabot.yml) checks weekly for updates to the backend (uv),
frontend and e2e (npm) and GitHub Actions. Minor and patch updates arrive as one grouped pull
request per folder; each major update arrives as its own pull request. Updates wait 7 days after a
release (`cooldown`) for the uv and npm folders, so a broken or compromised version is more likely
to be withdrawn first.

Dependabot pull requests are reviewed and merged like any other: they must pass every CI job,
including `audit`, and a major update needs its release notes read. Turn on Dependabot alerts and
security updates in the repository settings; security updates are not delayed by the cooldown.

## Not yet in place

- CI, Dependabot and branch protection have not run on a hosted repository yet. Making the CI jobs
  required checks is a repository setting for the app owner.
- No container image or operating-system package scanning; the Docker/Linux target is planned.
- No secret scanning in CI. Enable the hosting platform's secret scanning where it is available.
