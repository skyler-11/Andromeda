# Project profile template

Copy this structure to `.claude/project-profile.md` when initializing a new app. Populate facts
only after inspecting their evidence. Record unknowns as `unverified`; keep secrets, personal data,
private URLs and machine-specific paths out of the tracked profile.

## Identity

| Field | Verified value and evidence |
| --- | --- |
| Project name and purpose | `<value; evidence>` |
| Template version | `<value; evidence or unverified>` |
| Current stage | `<implemented / planned / unverified; evidence>` |

## Surfaces

For each independently buildable surface, list the manifest, actual framework versions, entry point,
test locations and existing commands. Include repository-relative paths as evidence.

| Surface | Manifest and entry | Stack/version | Tests and commands | Status |
| --- | --- | --- | --- | --- |
| `<backend / frontend / other>` | `<paths>` | `<verified stack>` | `<paths and commands>` | `<implemented / planned / unverified>` |

## Architecture and configuration

| Fact | Current evidence or status |
| --- | --- |
| API contract and OpenAPI | `<paths or unverified>` |
| Authentication and authorization | `<paths or unverified>` |
| Database and migration history | `<paths or unverified>` |
| Enabled optional modules | `<configuration authority or unverified>` |
| Deployment and CI | `<paths or unverified>` |
| Operational and security settings | `<safe configuration authority; never secret values>` |

## Team applicability

Record which of the eleven roles have existing work to inspect, which are applicable to explicitly
planned work, and which are not applicable. A planned role must not invent findings for missing code.

## Discrepancies and verification gaps

- `<current behavior versus intended behavior; evidence and follow-up>`
- `<unavailable test, environment or unanswered design decision>`

Code and tests establish current behavior, but a contract or architecture mismatch may indicate a
bug. Investigate discrepancies rather than automatically changing either side.
