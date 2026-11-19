---
name: feature-docs
description: Document a real feature end to end, including its flow, API, security and verification.
---

# Feature documentation

Use when asked to document an implementation or its frontend/backend flow. Find and read the actual
routes, schemas, services, frontend components, configuration and relevant tests first. If the
requested feature is missing, say so; describe a proposed design only if the user requests one and
label it clearly as proposed.

Choose the document location from the user's request or existing repository conventions. Do not
create a standalone document for a brief explanation unless requested.

For an end-to-end guide, include the sections that apply:

1. Purpose, scope and prerequisites.
2. Flow and architecture, optionally with Mermaid diagrams derived from the verified code.
3. Frontend and backend responsibilities, using repository-relative file links.
4. API request/response shapes, authorization, errors and side effects grounded in the contract.
5. Configuration, dependencies, failure modes, operational details and security boundaries.
6. Verification: name the relevant real tests, mark results as run or not run, and identify gaps.

Use synthetic examples; never disclose credentials, personal data or production endpoints. Do not
invent routes, test results or security guarantees. A security description is not a security audit;
perform a separate review only when requested.
