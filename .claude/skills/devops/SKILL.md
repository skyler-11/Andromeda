---
name: devops
description: Prepare Windows/IIS and Docker/Linux deployment, CI and operational configuration.
---

# Deployment and operations

Inspect the existing scripts, manifests and hosting assumptions before changing them. Support the
requested Windows/IIS and Docker/Linux deployment paths, but mark them as planned until implemented.
Avoid inventing servers, credentials, registries or CI secrets.

- Externalize configuration and keep secrets and personal data out of source, logs and images.
- Document prerequisites, startup, readiness, shutdown, rollback and health checks for each target.
- CI should run the available relevant tests, lint, build and security checks; do not claim a check
  runs before its workflow and tooling exist.
- Review worker counts, shared cache/token state, process lifetimes and Oracle driver mode when
  deployment changes them. Test in an authorized environment and record limits.
- Never publish, deploy, access production or alter infrastructure without explicit authorization.
