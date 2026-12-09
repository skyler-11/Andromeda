# Design language

The agreed visual direction for Andromeda. `frontend-design-system.md` explains how to use the
components; this file says how they should look and why. Apps re-brand through
`frontend/src/app/brand.css` and keep these rules.

We take principles from well-known products, not their assets: no Apple fonts or icons, and no
copied CSS from Linear, Stripe or Raycast.

## One idea: calm base, colour with purpose

Surfaces are neutral and separated by 1px hairlines. Colour carries meaning:
- **Accent:** the primary action, the active navigation item, focus rings and links.
- **Status colours:** success, warning, danger and info, and nothing else.
- **Gradients:** only in brand moments, the sign-in page and the Home hero.

## Styles by area

| Area | Reference | What that means here |
| --- | --- | --- |
| Sign-in and the pages around it (set password, maintenance, errors) | Apple + Raycast | Full-screen neutral background with a soft brand-colour glow; one centered frosted card (16px corners); large title; generous spacing; optional bento tiles |
| Dialogs and onboarding | Raycast | Centered focus card (16px corners), frosted backdrop, one clear primary action |
| Workspace: shell, navigation, lists | Linear | One top bar on a neutral surface with a hairline; compact hairline borders; quick hover states; collapsible sidebar |
| Data and settings: forms, System Health, tables | Stripe | Soft neutral page background, crisp cards, clear form hierarchy with labels above fields and help below |
| Home hero, "What's new", empty states | Apple | Large type, generous padding, bento grids |

Internal apps have no marketing site, so "landing page" means the sign-in page and the Home hero.

## Tokens

### Surfaces
| Token | Light | Dark |
| --- | --- | --- |
| Page background | `#F8FAFC` | `#0A0A0B` |
| Surface (cards, top bar, sidebar) | `#FFFFFF` | `#111113` |
| Raised (menus, dialogs, hover) | `#FFFFFF` | `#18181B` |
| Hairline | `#E5E7EB` (slate-200) | `rgb(255 255 255 / 0.08)` |
| Strong hairline (inputs) | `#CBD5E1` (slate-300) | `rgb(255 255 255 / 0.14)` |

Dark mode is neutral near-black, not navy. The accent supplies colour.

### Corner radius
| Token | Value | Use |
| --- | --- | --- |
| `radius-sm` | 6px | Buttons, inputs, selects, small badges |
| `radius-md` | 8px | Menus, popovers, inner panels, table frames, tabs |
| `radius-lg` | 12px | Workspace cards |
| `radius-xl` | 16px | Dialogs, the sign-in card |
| `radius-2xl` | 24px | Home hero, bento tiles |

Pills and avatars stay fully round.

### Depth
- **Inside the workspace:** hairlines, no shadows.
- **Floating layers only** (menus, dialogs, toasts, the sign-in card): one soft shadow.
- **Frosted glass** (`backdrop-blur`) only on small floating layers: dialog backdrops, menus and
  the sticky top bar. Blur is slow on remote desktops (Citrix, VDI). With
  `prefers-reduced-transparency`, use the solid surface instead.

### Type
Inter throughout, self-hosted.

| Role | Size / weight |
| --- | --- |
| Hero (sign-in, Home) | 36–44px / 700, tight tracking |
| Page title | 24px / 650 |
| Section title | 16px / 600 |
| Body | 14px / 400 |
| Small, table headers | 12–13px / 500 |

Use tabular figures (`tabular-nums`) in tables, metrics and times.

### Density
A per-user setting in Personalize: **Comfortable** (the default) or **Compact**.

| | Comfortable | Compact |
| --- | --- | --- |
| Table row | 44px | 36px |
| List item padding | 12px | 8px |

Touch targets stay at least 24px (WCAG 2.2) in both.

### Motion
Use the existing tokens: standard 200 ms, enter 300 ms decelerating, exit 200 ms accelerating.
- Menus, dialogs and drawers animate both in **and out**.
- Scroll reveals only on the sign-in page and the Home hero, never hiding content that has not
  animated yet.
- Everything respects `prefers-reduced-motion`.

## Patterns
- **Top bar:** one row, 56px, neutral surface with a bottom hairline. Logo and app name, then the
  navigation (top layout) or the page context (sidebar layout), then Personalize and the account
  menu. The active item uses the accent.
- **Sidebar:** neutral, monochrome icons; the active item gets an accent tint and a 2px accent
  bar. Collapses to an icon rail that is never clipped.
- **Page header:** title and one-line description on the left, the primary action on the right,
  aligned to the same content width as everything below.
- **Content width:** one container (`max-w-7xl`) with the page gutters. Narrow forms (change
  password, settings) center in it.
- **Forms:** create and edit in a centered dialog, not inline above lists. Labels above fields,
  help or error below, the primary button on the right of the footer.
- **Tables:** hairline-framed, sticky header, right-aligned row actions. Actions collapse into
  a "More" menu when space is short, never a horizontal scrollbar on desktop. Tooltips render
  in a portal so containers never clip them.
- **Tabs:** an underline style with no scrollbars. On narrow screens they scroll sideways with
  fade edges, or turn into a select.
- **Notices:** a calm inline banner with a 4% status tint, a hairline in the status colour and an
  icon. No heavy coloured blocks.
- **Empty states:** an icon in a soft tile, a one-line reason and the next action.

## Decisions made while implementing

Recorded when the spec left room or a rule had to win over a value above.

- **Control boundaries keep 3:1.** Inputs, selects and switches use a strong hairline of
  `#7C8595` (light) and `#76767F` (dark) instead of `#CBD5E1` and `rgb(255 255 255 / 0.14)`,
  because WCAG 1.4.11 and the contrast tests require 3:1 against every control surface.
  Text-labelled buttons use the ordinary hairline: their text identifies them.
- **Radius names are Tailwind's.** `rounded-sm` … `rounded-2xl` are redefined to the scale above
  (6, 8, 12, 16 and 24px), so the class names match the token names.
- **Dark surfaces.** The table's values are used as given; hover and muted fills are `#1D1D20`
  and row hover `#16161A`; secondary text is `#A1A1AA` (4.5:1 on every dark surface, including the
  hero). Notice washes are 6% in dark mode, because 4% is invisible on near-black.
- **The brand mark is solid.** The monogram uses the brand's own colour, not a gradient, so
  gradients stay in the two brand moments.
- **Top bar in the sidebar layout** shows nothing between the brand and the controls; the page
  header already says where the user is.
- **Tabs scroll sideways** with faded edges on narrow screens rather than turning into a select,
  so arrow-key navigation and the tab semantics stay the same everywhere.
- **Tables:** row actions fold into a "More" menu when the table would be wider than its frame,
  and always below a 640px frame. On phones, secondary columns (for example username and role in
  Users) are hidden rather than scrolled to. Role pills are neutral: a role is not a status.
- **Density** changes table rows and list items (signed-in devices); menus, navigation and form
  controls keep one size so touch targets never shrink.
- **Home stat cards** keep monochrome icons; only a card that asks for attention (warning or
  danger, with a value above zero) gets a small status dot.
- **Sign-in** reads "Welcome back" with "Sign in to {app}" below it. The bento tiles show from
  768px up and are hidden on phones.
- **References.** A failed request shows its request ID (first 8 characters on screen, the full
  value read out and copied). A crash shows the reference of its browser error report, an ID the
  browser chooses (`web-…`) and the server logs as that report's request ID.
