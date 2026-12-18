---
name: testing-standards
description: Design focused behavior, integration, contract, security and component tests.
---

# Testing standards

Start from the user-visible requirement and the current behavior. Add focused tests that fail
without the change and cover meaningful edge cases. Prefer existing runners, fixtures and
repository patterns over new tooling. Do not test constants or implementation details merely for
coverage.

- For API changes, test successful behavior and applicable authentication, authorization,
  validation, response contract, request ID and security cases. Public routes do not need artificial
  401/403 cases, and routes with no relevant input do not need invented 422 cases.
- Verify contract changes on both backend and frontend. Test optional modules enabled and disabled:
  no route, job, external connection or required module secret when disabled.
- For UI changes, test user interactions, accessibility-relevant behavior and loading/error states.
- For writes, cover applicable ownership restrictions, rollback, audit outcome, duplicate
  submission and concurrent changes. For lists, check bounds, ordering and filter transitions.
  For example, a permitted role still must not see a record outside its authorized scope.
- For performance questions, follow [performance engineering](../performance-engineering/SKILL.md)
  and supply comparable observations. Do not turn a workstation timing into a universal threshold.
- Test database migrations against a clean database and representative upgrade data. Use a real
  Oracle test environment for Oracle claims; label it unverified if unavailable.
- Use synthetic data, isolated databases and fake integrations. No production service access.
- Run the smallest relevant test set, expanding when failures warrant it. Report exact commands,
  pass/fail results, skips and missing tools. Do not invent counts or claim unrun checks passed.
