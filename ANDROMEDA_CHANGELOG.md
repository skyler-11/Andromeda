# Andromeda changelog

Changes to the Andromeda template itself. Apps built from Andromeda record their own changes in
`CHANGELOG.md` and never edit this file, so template updates merge without conflicts.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). Release tags are `andromeda-vX.Y.Z`. See
[docs/RELEASING.md](docs/RELEASING.md).

## [Unreleased]

## [0.1.0] - 2026-11-19

### Added

- Project identity, architecture, API contract and a tool-neutral `AGENTS.md` entry point.
- Agent team in `.claude/` (11 agents, 17 skills) with curated lessons in `LESSONS.md`.
- Backend platform on FastAPI: settings, response envelope, error handling, request IDs,
  security headers, synchronous SQLAlchemy database, optional-module registration, and the
  `/health/live`, `/health/ready` and `/meta` routes.
- Frontend shell in React and strict TypeScript, with API types generated from OpenAPI and ESLint
  layer-boundary rules.
- GitHub Actions CI running backend and frontend checks.
- Separate app and template versions; `/meta` reports both as `version` and `platformVersion`.
