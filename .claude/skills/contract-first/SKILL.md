---
name: contract-first
description: Coordinate compatible API and data-contract changes across backend and frontend.
---

# Contract-first work

For cross-layer changes, identify consumers and describe request and response types, status codes,
authentication, authorization, errors, pagination and side effects before implementing them.
Check the current contract and actual code; record disagreements as findings rather than choosing
one silently.

- Classify changes as additive or breaking. Ask before an unapproved breaking change.
- Only the architect or backend developer changes the shared API contract, coordinating with
  frontend, integration and database owners.
- Keep Pydantic schemas and OpenAPI accurate. Update the contract and generated client types when
  present; do not claim client generation exists before it is implemented.
- Test compatible request/response behavior and applicable rejection paths on both sides.
- Document behavior, required settings, migration order and consumer action in a handoff when useful.
  Do not invent a persistent handoff for a small self-contained change.
