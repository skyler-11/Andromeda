---
name: system-design
description: Decompose cross-layer work, define boundaries, delegate safely and verify integration.
---

# System design and orchestration

1. Determine the user outcome, existing behavior, constraints and acceptance criteria. Ask about
   consequential ambiguity instead of delegating an assumption.
2. Inspect affected components and distinguish platform, optional module and app feature boundaries.
   Prefer the simplest design that meets the requirement; do not build a plugin framework by default.
3. Define API/data contracts and dependency order. Explicitly identify security, data migration,
   concurrency, operational and rollback risks where relevant.
4. Delegate independent, clearly scoped tasks with file ownership, inputs and expected results.
   Avoid concurrent edits to the same files. Use the smallest team that can do the work.
5. Reconcile results, arrange relevant behavior tests and review, and verify integration. Report
   evidence and unresolved risks; a specialist's claim alone is not validation.

Use the team charter for lanes. Write or update `PLAN.md` and `CONTRACT.md` when durable coordination
is needed, preserving other contributors' content. Treat code as current behavior, not a guarantee
that the intended design is correct or implemented.
