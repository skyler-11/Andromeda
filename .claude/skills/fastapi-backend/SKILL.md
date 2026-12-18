---
name: fastapi-backend
description: Implement FastAPI services, schemas and HTTP behavior using Andromeda's backend boundaries.
---

# FastAPI backend

## Feature workflow

1. Identify the caller, permission and resource scope, expected outcome and side effects.
   Follow `contract-first` before changing the API. Identify the platform, module or feature owner.
2. Agree persistence constraints, transaction ownership and migration order with the database
   owner. Identify what must roll back together and how a repeated write should behave.
3. Implement only the layers needed. Prefer functions for pure transformations, classes for
   meaningful state or resource lifetimes, Pydantic at validation boundaries and separate ORM
   models for storage. Do not introduce a singleton session or a class per helper.
4. Wire routes and lifespan resources through existing registration points. Translate specific
   failures at the appropriate boundary, retaining the cause with `raise ... from exc` when
   translating exceptions. Bound external calls and preserve cancellation and cleanup.
5. Verify applicable cases in [testing standards](../testing-standards/SKILL.md), regenerate
   contract artifacts when affected, and report migration, configuration and consumer implications.

Example: a failed import must not leave partial accepted rows or a success audit event. A file
checksum identifies content; it does not by itself guarantee that retrying a write is safe.

## Implementation checks

- Read the existing route, service, repository, settings and tests before changing behavior. Define
  request and response schemas separately from persisted models, with explicit validation and
  response models where applicable.
- Keep HTTP details in routers, orchestration in services and database operations in repositories.
  Use dependency injection for sessions, identities and external adapters. Avoid adding layers or
  protocols without a concrete reason.
- Synchronous SQLAlchemy is the default. A synchronous route can perform sync database work in
  FastAPI's worker pool. In an async route, offload the **entire** synchronous unit of work,
  including session creation and cleanup; do not share active sessions across threads or tasks.
- Register optional modules explicitly. A disabled module has no routes, jobs, external connections
  or required secrets. Validate enabled configuration at startup.
- Check authentication and authorization on the server. Handle validation and expected failures
  with the established envelope and non-sensitive errors; log actionable diagnostics without
  credentials or personal data.
- Bound pagination and query work; check N+1 queries and transaction behavior. Use measured
  performance data before adding caches.
- Update the contract, callers, relevant documentation and focused tests together. Test successful
  behavior and applicable auth, authorization, validation and security paths.
