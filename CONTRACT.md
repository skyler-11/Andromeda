# Andromeda API contract

Shared conventions every endpoint follows. Endpoint details live in the generated OpenAPI schema
([backend/openapi.json](backend/openapi.json)); the frontend's types are generated from it.
Owners: `architect` and `backend-developer`.

Status: **skeleton**. Sections marked *planned* are intended but not yet implemented.

## 1. Base path and versioning

- All JSON endpoints live under `/api/v1`. Interactive docs: `/api/v1/docs` (disabled in
  production). Schema: `/api/v1/openapi.json`.
- Additive changes (new endpoints, new optional fields) stay in `v1`. Removing or renaming a field,
  or changing its meaning, is breaking and needs an ADR and a migration path.

## 2. JSON casing

Python uses `snake_case`; JSON on the wire uses `camelCase` (`shortName`, `errorCode`,
`requestId`). API schemas inherit `ApiModel`, which applies this automatically.

## 3. Success envelope

```json
{ "status": "success", "code": 200, "message": "Application metadata", "data": { } }
```

`code` mirrors the HTTP status. `data` is typed per endpoint. Binary downloads are the only
exception and must be documented on the endpoint.

## 4. Error envelope

```json
{
  "status": "error",
  "code": 422,
  "message": "The request is invalid",
  "error": {
    "type": "ValidationError",
    "title": "Unprocessable Content",
    "errorCode": "VALIDATION_FAILED",
    "details": [{ "loc": ["query", "value"], "msg": "...", "type": "int_parsing" }]
  },
  "requestId": "4f1c..."
}
```

- `code` is **always** the numeric HTTP status. The frontend branches on `error.errorCode`, a
  stable machine string. (Deliberate divergence from DIANA, where `code` was sometimes a string.)
- Messages are safe for users: no stack traces, SQL, internal details or echoed input values.
- Validation `details` never include the submitted value.
- Unhandled errors return 500 with a generic message; details go to the server log with the
  request ID.

Platform error codes: `VALIDATION_FAILED`, `HTTP_ERROR`, `INTERNAL_ERROR`, `NOT_READY`. Modules and
features define their own codes in their constants modules.

## 5. Request IDs and headers

- Every response carries `X-Request-ID`. A client-supplied value matching `[A-Za-z0-9._-]{1,64}` is
  reused; anything else is replaced with a generated ID. Error bodies repeat it as `requestId`.
- Every response carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer` and `Cross-Origin-Opener-Policy: same-origin`.

## 6. Platform endpoints

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/v1/health/live` | public | Process is running |
| `GET /api/v1/health/ready` | public | Dependencies (database) reachable; 503 `NOT_READY` otherwise |
| `GET /api/v1/meta` | public | App name, short name, app `version`, template `platformVersion` and enabled module names |

The frontend composes navigation and routes from `meta.modules`. Hiding UI is convenience only:
a disabled module registers no backend routes.

## 7. Authentication, CSRF, pagination (*planned*)

To be defined with the authentication work: session cookies, CSRF, JWT expiry status mapping,
roles (`SUPER_ADMIN`, `ADMIN`, `USER`), and the pagination envelope.

## 8. Changing the contract

1. Change backend schemas/routes and tests.
2. `backend`: `uv run python -m app.openapi_export`.
3. `frontend`: `npm run gen:api`, fix type errors, update tests.
4. Update this file if a shared convention changed.

CI fails if `openapi.json` or the generated frontend types are stale.
