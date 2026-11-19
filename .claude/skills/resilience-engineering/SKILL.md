---
name: resilience-engineering
description: Analyze and test timeouts, retries, failure isolation and recovery.
---

# Resilience engineering

For each changed dependency or background job, identify what happens when it is slow, unavailable,
returns bad data, partially succeeds or delivers a request twice. Define expected behavior and
the user-facing consequence before selecting a mechanism.

- Set timeouts and retry limits; use backoff and jitter where appropriate. Retry writes only with
  an idempotency strategy. Consider transaction boundaries and duplicate delivery.
- Use isolation, bounded queues or circuit breakers when evidence and failure impact justify them.
  Avoid silent success-shaped fallback for failed work.
- Ensure startup, shutdown and cancellation release resources and do not abandon important work
  without an observable outcome.
- Test failure and recovery with controlled fakes or an explicitly authorized test environment.
  State the hypothesis, observed evidence and limits. Never inject failure into production.
- Recommend fixes to the owning builder; coordinate shared tests and fixtures with QA.
