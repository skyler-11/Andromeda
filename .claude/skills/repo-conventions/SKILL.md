---
name: repo-conventions
description: Match existing repository patterns and tooling before changing code or configuration.
---

# Repository conventions

1. Read the relevant files, manifests, tests and instructions before editing. Distinguish real
   conventions from examples or aspirational documentation.
2. Keep the change limited to the requested behavior and directly affected callers, tests and docs.
   Preserve existing user changes; don't perform unrelated cleanup.
3. Use existing tooling and formatting. Avoid new dependencies or abstractions unless the task
   requires them. Do not copy secrets or production configuration into examples.
4. If existing code conflicts with a documented requirement, investigate the intended behavior and
   flag the conflict rather than blindly copying the pattern.
5. Run the smallest relevant available check. Report commands, actual results and anything not run.
   Never assume a planned tool or directory exists.
