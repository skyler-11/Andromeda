# Versioning and releases

Andromeda tracks two independent versions so that template updates never conflict with an app's
own history.

| | Template (Andromeda) | App built from Andromeda |
| --- | --- | --- |
| Version source | `backend/app/platform/version.py` (`PLATFORM_VERSION`) | `backend/app/version.py` (`APP_VERSION`) |
| Must also match | — | `backend/pyproject.toml` and `frontend/package.json` `version` |
| Changelog | `ANDROMEDA_CHANGELOG.md` | `CHANGELOG.md` |
| Tag | `andromeda-vX.Y.Z` | `vX.Y.Z` |
| Edited by | Template releases only | The app only |

`GET /api/v1/meta` reports both: `version` (app) and `platformVersion` (template).
`backend/tests/unit/test_versions.py` fails when the app version sources disagree, when a version
is not SemVer, or when `PLATFORM_VERSION` has no dated `ANDROMEDA_CHANGELOG.md` entry.

## Rules

- Both versions follow [Semantic Versioning](https://semver.org/). While on `0.x`, a minor bump
  may contain breaking changes; call them out under a **Breaking** note in the changelog.
- Record each notable change under `## [Unreleased]` in the same commit as the change. Use the
  [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) sections: Added, Changed, Deprecated,
  Removed, Fixed, Security.
- Describe behavior that exists and was checked. Do not list planned work.
- The template repository never edits `CHANGELOG.md`, `backend/app/version.py` or the
  `version` fields of the manifests after creating them. Those belong to each app. The one
  exception is `CHANGELOG.md`'s sample content: user-facing notes of the template's own history, so
  What's new and the landing page show real notes in the template.

## Releasing the template

1. Run every check in `AGENTS.md`.
2. In `ANDROMEDA_CHANGELOG.md`, rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD` and add a
   new empty `## [Unreleased]` above it.
3. Set `PLATFORM_VERSION` to `X.Y.Z` and run the backend tests.
4. Commit, then tag: `git tag -a andromeda-vX.Y.Z -m "Andromeda X.Y.Z"`.

## Releasing an app

Same steps, using `CHANGELOG.md`, `APP_VERSION` plus both manifest versions, and a `vX.Y.Z` tag.

## Starting an app from the template

`tools/new_app.py` (see [GETTING_STARTED.md](GETTING_STARTED.md)) replaces the sample notes in
`CHANGELOG.md` with an empty `## [Unreleased]`; the app keeps its version at `0.1.0` until its
first release. `platformVersion` shows which template release the app is built on; after merging
template updates from the `template` remote, read `ANDROMEDA_CHANGELOG.md` for what changed.
Because template tags are prefixed `andromeda-`, fetching them never clashes with app tags.
