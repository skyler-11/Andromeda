---
name: documentation
description: Write accurate developer guides, runbooks, ADRs and feature documentation.
---

# Documentation

Read the implementation, tests, configuration and relevant contract before describing current
behavior. Label planned designs as proposed and identify verification gaps. Prefer existing
documentation locations and update affected guides alongside behavior.

- Write setup guides with prerequisites, actual commands and a clear verification step.
- Record consequential decisions and trade-offs in ADRs; document migration and rollback limits.
- Write operational runbooks with environment requirements, safe checks and escalation steps.
- Keep examples synthetic and free of credentials, personal data and production endpoints.
- Use `feature-docs` for an end-to-end feature guide when appropriate; do not fabricate routes,
  output shapes, test outcomes or diagrams of unimplemented behavior.
