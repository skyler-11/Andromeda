---
name: fleet-init
description: Initialize or verify an evidence-based project profile for the Andromeda agent team.
---

# Fleet initialization

Use `/fleet-init` when starting an app from Andromeda or when its profile may have drifted. This
skill prepares context for the team; it does not provision infrastructure, install dependencies,
modify application behavior or automatically copy the team into other repositories.

## Choose a mode

- **Init:** no profile exists or the user requests initialization. Inspect the repository, then use
  `references/project-profile.template.md` to create `.claude/project-profile.md`.
- **Doctor:** a profile exists and the user asks to check it. Compare its claims to current evidence
  and report stale, missing or unverified entries. Update it only when requested.

If init would replace an existing profile, show what would change and obtain user consent first.
Preserve any custom material; do not overwrite or synchronize other repositories. If the project is
pre-alpha, record implemented surfaces as absent and intended choices separately.

## Gather evidence

1. Inspect project instructions, manifests, entry points, test configuration and source layout.
   Read the files behind the claims; do not infer a framework or runnable command from folder names.
2. Record current app identity, implemented surfaces, actual versions and commands, contract and
   configuration authorities, enabled modules, deployment targets and known verification gaps.
   Point to evidence using repository-relative paths.
3. Mark unknown or absent information explicitly. Planned modules or dependencies are not
   implemented merely because the architecture mentions them.
4. Evaluate agent applicability against work that exists or is explicitly planned. A role can be
   useful for future implementation without there being code to review today.
5. Identify conflicts between current behavior and intended architecture or contract. Report them;
   do not silently rewrite the requirements or application to make the profile look consistent.
6. Never record credentials, personal data, private endpoints or machine-specific reference paths
   in a tracked profile. Keep local-only details outside version control under the user's control.

## Report

Summarize verified surfaces and their evidence, profile path, unverified facts, applicable roles,
and any conflicting instructions. In doctor mode, list each stale claim and what evidence contradicts
it. Do not claim validation of code, deployments or tools that were not run.
