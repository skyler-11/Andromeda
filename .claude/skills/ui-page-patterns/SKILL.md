---
name: ui-page-patterns
description: Choose Andromeda page layouts, interactions and UI verification criteria while preserving approved designs.
---

# Page design playbook

Apply the [team approval rules](../../TEAM.md) first. Read the [design language](../../../docs/design-language.md)
and [component guide](../../../docs/frontend-design-system.md), then inspect a comparable screen
and actual exports in `frontend/src/platform/ui`. Patterns guide new work, not retrofits.

| User task | Starting layout |
| --- | --- |
| Manage a list | Title and primary action, optional real totals, attached search/filters, table and paging |
| Inspect a record | Main details with summary/history alongside; stack on narrow screens |
| View a dashboard | Summary metrics, trends and relevant activity or quick links |
| Monitor operations | Current status and freshness, trends, then diagnostics and drill-down links |
| Configure settings | Related field groups, inline validation, explicit save and unsaved-state behavior |
| Complete a sequence | Named current step, inputs, review and outcome; preserve work on recoverable errors |
| Run a report | Parameters, result summary, data and export with explicit scope |
| Sign in | Existing branded shell and focused form; avoid unrelated navigation |

Use links for destinations that need deep links, tabs for peer panels, disclosure for optional
detail, a drawer for contextual inspection and a dialog for a focused decision. For example,
keep System Health links addressable rather than turning them into transient local tabs.
These are interaction choices, not a promise that every component exists. Reuse existing
primitives; propose missing ones only for a concrete need.

Use semantic tokens, density spacing and purposeful motion. Check light/dark themes, personal
accents, compact density, reduced motion, keyboard focus and accessible names. At narrow,
intermediate and wide sizes, check long text, reachable actions and scroll ownership.
For example, a visible table can still have its row menu clipped; check the button bounds.
Report which states and sizes were actually observed and which remain proposed.
