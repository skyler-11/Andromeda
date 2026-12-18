---
name: performance-engineering
description: Plan and assess comparable frontend, API and database performance measurements before optimization.
---

# Performance evidence

- Define a user action and metric. Separate interaction-to-render time, network duration,
  server time, database wait and query work. A slow page alone does not identify the database.
- Specify an authorized isolated environment, synthetic data size, role, enabled modules,
  build mode, database dialect, worker count, concurrency and cold versus warm state.
- Ask QA or the builder for a repeatable baseline and comparable rerun. Include sample count,
  errors, timeouts and relevant distributions or counts. Do not use a percentile from too few
  observations as a release gate. Use an agreed budget or report differences without a verdict.
- Check correctness alongside speed: identical visible results, permission scope, freshness
  and recovery. Prefer measuring the suspected cause before suggesting a cache or new index.

Example: for a slow account list, compare query counts for small and full pages with the same
filters. If queries grow per row, inspect related-record loading. If counts stay fixed, examine
query duration and rendering separately. Report what the measurements rule out and what they do not.
