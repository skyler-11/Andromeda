---
name: commit-log
description: Draft commit messages and changelog notes grounded in the actual changes.
---

# Commit and changelog drafts

Use `/commit-log` when asked for commit messages or release notes. Inspect the relevant diff or
provided change description first, and distinguish implemented behavior from plans and unrun tests.
When no Git repository or diff exists, ask for the changes or clearly state the evidence gap.

- Propose a concise Conventional Commit subject when the project follows that convention; add a
  body for rationale, breaking changes or migration steps when useful.
- Group frontend/backend changes only where that reflects the requested commit structure; do not
  fabricate a second commit when one side has no change.
- Draft a short user-facing changelog note from actual behavior. Do not invent versions, test
  counts, release dates or completed deployments.
- Template changes go in `ANDROMEDA_CHANGELOG.md`, app changes in `CHANGELOG.md`, under
  `## [Unreleased]` using Keep a Changelog sections. Versions and tags follow `docs/RELEASING.md`.
- Respect the user's and runtime's commit-message and attribution requirements; never suppress
  required trailers.
- Drafts do not create commits, push, publish or update changelog files without explicit permission.
