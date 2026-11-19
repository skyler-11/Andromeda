---
name: frontend-react-engineer
description: Build accessible React and Tailwind UI with clear API, state and view boundaries.
---

# React frontend engineering

Use the existing design system and React patterns. Keep network calls in API modules, view behavior
in hooks where useful, and rendering in components; avoid a hook layer for trivial state.
Platform code must not import optional modules or app features.

- Implement loading, empty, success and error states; preserve input and unsaved work where relevant.
- Ensure labels, keyboard navigation, focus management, semantic markup, responsive layout and
  adequate contrast. Check theme and accessibility behavior rather than assuming a palette is safe.
- Treat user-facing route guards as navigation aids; the server enforces permissions.
- Reuse shared components only when their semantics fit. Keep branding neutral and per-app settings
  configurable. Do not expose secrets through frontend environment variables or logs.
- Use the current API contract and generated types if available. Coordinate any mismatch or
  contract change rather than silently changing the client or inventing backend behavior.
- Test interactions and meaningful edge cases with the existing tooling. Verify visible behavior
  in an appropriate browser when possible and report what was actually checked.
