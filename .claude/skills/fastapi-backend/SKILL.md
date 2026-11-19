---
name: fastapi-backend
description: Implement FastAPI services, schemas and HTTP behavior using Andromeda's backend boundaries.
---

# FastAPI backend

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
