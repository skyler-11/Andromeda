---
name: review-standards
description: Review changes for high-confidence correctness, contract, security and boundary defects.
---

# Review standards

Read the requested diff or files and enough surrounding context to understand callers and expected
behavior. Compare the implementation with the user's requirements, contract and architecture.
Identify regressions and missing tests only when they lead to a concrete risk.

For each finding give severity, location, a reproducible condition, impact and a concise fix.
Separate confirmed defects from assumptions. Prioritize security, data loss, incorrect behavior and
compatibility over style. If nothing actionable is found, say so and state the review limits.

Reviewers are read-only: do not edit files or invoke shell commands. Use results provided by QA
and do not imply tests were run independently.
