---
name: anti-pattern-standards
description: Assess whether duplication, layering or shared abstractions cause concrete maintenance costs.
---

# Maintainability review

1. Trace one relevant change through callers and dependencies. Check ownership against
   [architecture](../../../ARCHITECTURE.md); distinguish a boundary violation from a preference.
2. For duplication, identify the rule that must change together and cite its implementations.
   Similar markup alone is not enough. Check whether the shared layer can remain domain-neutral.
3. For indirection, identify what a wrapper isolates, who consumes it and whether removal would
   weaken a contract, provider boundary, test seam or disabled-module behavior.
4. Recommend the smallest safe correction, its owner and a behavior check. Do not propose
   wholesale rewrites or report file length alone as a defect.

Example: if two modules repeat a display pattern, share presentation only when semantics match.
Do not move a module's status rules into platform UI just to eliminate similar badge markup.
