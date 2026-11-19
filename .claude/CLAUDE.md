# Andromeda project instructions

Read `IDENTITY.md`, `ARCHITECTURE.md`, and `.claude/TEAM.md` for project goals, boundaries,
and team coordination. Use the `andromeda-platform` skill for project-specific guidance.
Before starting, read the **All roles** section and your role's section of `.claude/LESSONS.md`;
propose new evidence-backed lessons in your report.
Read `.claude/project-profile.md` if it exists; verify its facts against the current repository.

The project is pre-alpha: do not describe planned code, tools, contracts, or services as already
implemented. Read the actual files and manifests before relying on them. If current behavior
conflicts with the intended contract or architecture, investigate rather than assuming either wins.

CATHERINE and DIANA are read-only references. Never change them or connect to their production
services. Do not copy secrets, personal data, production settings, or proprietary assets.
Confirm reuse rights before importing source code or assets.

Work in the requested scope, protect existing changes, and run the relevant available checks.
Record notable changes under `## [Unreleased]` in the same change: template work in
`ANDROMEDA_CHANGELOG.md`, app work in `CHANGELOG.md`. Follow `docs/RELEASING.md` for versions.
Ask the user when a consequential requirement or design choice cannot be inferred. No commits,
external publication, production access, or destructive operations without explicit authorization.
