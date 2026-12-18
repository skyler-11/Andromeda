# Frontend design system

Andromeda's shared React components, tokens and app shell. Screens in the platform, in optional
modules and in app features are built from these pieces, so a new app only writes its own pages.

Component structure informed by the DIANA frontend (Apache-2.0); code rewritten for Andromeda.

## Where things live

| Path | Contents |
| --- | --- |
| `frontend/src/platform/ui/` | The kit. Import from the barrel: `import { Button, Field, Input } from '@/platform/ui'`. |
| `frontend/src/platform/ui/theme/tokens.css` | Colour scales and semantic tokens (light and dark). |
| `frontend/src/app/brand.css` | **App-owned** brand colours; the one file to edit when re-branding. |
| `frontend/src/platform/layout/` | App shell: top bar, sidebar, mobile drawer, navigation rules. |
| `frontend/src/platform/errors/` | Error page layout and the 404, 403, 500, 503 and session-expired pages. |
| `frontend/src/platform/dashboard/` | Home page: greeting, stat cards from `GET /api/v1/dashboard`, quick links. |
| `frontend/src/platform/ui/gallery/` | Development-only gallery at `/dev/ui`. |
| `frontend/src/platform/preferences/` | Personalize menu and account preferences (theme, accent, layout). |
| `frontend/src/platform/help/`, `frontend/src/help/` | Help centre and search; the app's own help pages (Markdown). |
| `frontend/src/platform/whatsnew/`, `frontend/src/platform/content/` | What's new (release notes) and the shared Markdown renderer. |
| `frontend/src/platform/api/query.ts` | TanStack Query defaults and `remoteState()`. |
| `frontend/src/platform/system/` | System health (SUPER_ADMIN): monitoring tabs, live log, exports and `PurgeFlow`. |
| `frontend/src/platform/vitals/` | Web Vitals collection (`installWebVitals`, route patterns). |

Files follow the repository layering: `*.view.tsx` render, `*.hook.ts` hold state and context,
plain `*.ts` hold helpers and styles. Default component text is in `ui/ui.messages.ts`; error page
text is in `errors/errors.messages.ts`.

## Visual language

The agreed direction is [design-language.md](design-language.md) ("design v2"): a cosmic,
disciplined brand. In short:

- **Palette.** Deep navy for the base, sky blue for action, comet gold as a rare highlight
  (60-30-10). **Dark is the default** (`#0F1126` page, `#1B1E45` surface, `#23275A` raised,
  `#0B0D20` inset); light mode is available (`#F5F7FC` page, white surfaces).
- **Gradients only in fixed places:** the top bar (`topbar`) and the sign-in brand panel
  (`brand-panel`, the same stops), the sign-in and Home starlight glows
  (`auth-glow`, `hero-glow`; sign-in adds a faint gold glow), the primary button
  (`action-gradient`), the active tab and navigation item (a soft accent fill), and the tinted
  sidebar icon tiles. Cards, tables and forms stay flat with hairlines.
- **Gold is never text.** `gold` marks active borders, "New" badges (`Badge highlight`), icons
  and hover (interactive cards get a gold edge). Eyebrow labels use the accent or muted colour.
  `gold-strong` exists for the rare case where gold must carry meaning as text.
- **Depth:** one soft shadow, `shadow-float`, on floating layers only. Frosted glass
  (`surface-glass`, `surface-frost`, `backdrop-scrim`) only on small floating layers, dialog
  backdrops and the password tips beside sign-in forms; under `prefers-reduced-transparency` they use the solid surface.
- **Motion** comes from `motion.css` (Motion, below): pages, menus, dialogs, the drawer, toasts,
  the tab indicator, first table rows, skeletons and stat numbers animate. Under
  `prefers-reduced-motion` entrances become a short fade and everything else stands still.

### Type

Three self-hosted families (SIL Open Font License 1.1), Latin subset, `font-display: swap`, only
the weights used. Files and licence texts live in `frontend/src/assets/fonts/<family>/`; the
`@font-face` rules are in `base.css`.

| Family | Utility | Use | Files | Source and version |
| --- | --- | --- | --- | --- |
| Inter | `font-sans` (default) | Body, forms, tables: 14px, 400-600, normal letter spacing | `inter-latin-wght-normal.woff2` (variable, 48 kB: smaller than four static weights) | Fontsource `@fontsource-variable/inter` 5.3.1, Google Fonts v20 |
| Plus Jakarta Sans | `font-display`; h1-h3 by default | Hero 40px/700, page title 24px/700, section and card titles 18px/600 | `plus-jakarta-sans-latin-600-normal.woff2`, `-700-` (12 kB each) | Fontsource `@fontsource/plus-jakarta-sans` 5.3.1, Google Fonts v12 |
| Geist Mono | `font-mono`; `code`, `pre`, `kbd` | Logs, request IDs, code: `text-code` (12.5px), 400-500 | `geist-mono-latin-400-normal.woff2`, `-500-` (10 kB each) | Fontsource `@fontsource/geist-mono` 5.3.1, Google Fonts v6 |

Roles: `text-hero` (sign-in and Home; 32px on phones up to 40px), `text-title` (page titles),
`text-section` (section and card titles), body `text-sm`, `text-code`. No negative tracking.
Tables and `<time>` use tabular figures. To add a weight, copy its Latin `woff2` from the same
Fontsource package version and add an `@font-face` rule; never load fonts from a CDN.

## Motion

Durations, easings, keyframes and `animate-*` utilities live in `platform/ui/theme/motion.css`
(imported after `tokens.css`); `docs/design-language.md` (Motion) says when to use each.

| Token | Value | Use |
| --- | --- | --- |
| `--motion-instant` | 80 ms | Presses (`press`, on every button: scale 0.98 while held) |
| `--motion-fast` | 150 ms | Quick exits (menus and dialogs leaving), reduced-motion fades |
| `--motion-standard` (`--motion-base`) | 200 ms | State changes; `transition` and `transition-colors` default to it |
| `--motion-enter` / `--motion-exit` | 300 / 200 ms | Things appearing / leaving |
| `--motion-slow` / `--motion-slower` | 400 / 600 ms | Large surfaces (slides) / hero entrances and data reveals |
| `--ease-standard`, `--ease-enter`, `--ease-exit`, `--ease-spring` | | State change; decelerate; accelerate; a gentle overshoot for menus and dialogs |

Transition utilities: `duration-instant|fast|standard|enter|exit|slow` and `ease-*`. Headless UI
layers use its `transition` prop plus `motion-pop` (menus, popovers, dialog panels: spring in,
quick out), `motion-fade` (backdrops) or `motion-drawer`.

Animation utilities (`animate-<name>`), by category:

- **Enter / exit:** `fade-in`, `fade-out`, `fade-up|down|left|right`, `scale-in`, `scale-out`,
  `slide-in-top|bottom|left|right`, `page-in` (every page, in `AppShell`), `page-out`, `rise`
  (heroes and the sign-in pages).
- **Lists:** `list-item-in`, `row-enter`. Set `style={staggerStyle(index)}` (`--stagger-index`);
  the delay (40 ms a step) stops growing after 12 items. `DataTable` staggers its first rows once
  (`useFirstReveal`; never virtual rows); Home's stat cards stagger on mount.
- **Feedback:** `shake` (wrong password), `headshake`, `wobble`, `heartbeat`, `attention`,
  `soft-pulse` and `soft-ping` (three times, then still).
- **Loading:** `shimmer` with the `skeleton-shimmer` background (`Skeleton`), `spin-slow`,
  `dot-bounce`, `dot-pulse`, `indeterminate` (a bar inside an `overflow-hidden` track),
  `progress-fill` (add `origin-left`). Tailwind's own `animate-spin` stays for `Spinner`.
- **Data:** `bar-grow` / `bar-grow-x` (add `origin-bottom` / `origin-left`; staggered like
  lists), `draw-in` and `check-draw` for SVG strokes (give the path `pathLength={1}`), and
  `useCountUp(value, { decimals })` for numbers: it counts once on mount and shows later values at
  once; render the exact value in an `sr-only` span and the counting one `aria-hidden` (Home and
  System health stat cards). Chart.js charts animate themselves (off under reduced motion).
- **Overlays:** `dialog-in`, `dialog-out`, `toast-in`/`toast-out` (from below, used by toasts),
  `toast-in-right|left|down`, `toast-out-right|left|up`, `accordion-down`/`accordion-up` (set
  `--accordion-height`; animates height, so small panels only).
- **Decorative:** `float-sm|md|lg`, `aurora` (with the `hero-aurora` layer inside an `isolate`
  hero, as on Home and the landing page), `gradient-shift`, `orbit` (`--orbit-radius`), and for
  the error-page scenes `twinkle`, `sway`, `beacon` and `revolve` (SVG parts need a
  `transform-box`/`transform-origin`, see `ErrorScene.view.tsx`). Heroes and scenes only.

Rules: animate `transform` and `opacity` only (shimmer and aurora move a background, strokes move
`stroke-dashoffset`); only loaders and hero and scene decorations repeat; `watchPageVisibility()` (called in
`main.tsx`) sets `html[data-page-hidden]`, which pauses every animation in a hidden tab. Do not
write `duration-150` or `ease-out` in components.

**Reduced motion.** The global block at the end of `motion.css` finishes transitions at once and
stops repeats; entrances (`*-in`, `row-enter`, `rise`, …) become a 150 ms fade, exits a 150 ms
fade-out, and feedback, loaders, data reveals and decorations stand still. `prefersReducedMotion()`
is the JS check: `useCountUp` returns the value at once and `useFirstReveal` never staggers.
Decorations are also written `motion-safe:` (the hero aurora is not rendered at all).
`motion.test.ts` fails when an `--animate-*` has no keyframe, is not covered by the reduced-motion
block, repeats without being a loader or decoration, or animates a layout property. The gallery
(`/dev/ui`, Motion) previews every utility with **Replay**.
## Surfaces, spacing and density

- **Content width:** pages use the full width with `PAGE_GUTTERS` (`px-4 sm:px-6 lg:px-8`), capped
  at 1920px (`PAGE_WIDTH`), for the page, its header, banners and, in the top layout, the top bar,
  so edges line up. Data pages (lists, System health, logs, Help) fill it; dashboards use grids of
  up to four columns.
- **Narrow content** keeps a readable column with a panel beside it on wide screens (under it on
  small ones), never a lone centred column: change password and set password show the password
  rules and tips (`PasswordTips`), a request shows its summary and timeline, a help article shows
  more topics.
- **Density** (Personalize): `data-density="comfortable"` (default) or `"compact"` on `<html>`
  sets the `--density-*` variables (`tokens.css`), exposed as Tailwind spacing (`h-row`, `py-item`,
  `px-cell-x`, `min-h-control`, `p-card`, `h-nav`, `size-tile`, `space-y-section`, …):

  | Token | Comfortable | Compact | Used by |
  | --- | --- | --- | --- |
  | `row` | 44px | 36px | table rows (`h-row`) |
  | `item` | 12px | 8px | list items, grid gaps of cards; menu items, inputs and field gaps use half |
  | `cell-x` / `cell-y` | 16 / 8px | 12 / 4px | table and log cells |
  | `control` / `control-sm` | 36 / 32px | 32 / 28px | buttons (md / sm), icon buttons, inputs, tabs, table headers |
  | `card` | 20px | 16px | card body, stat cards (headers and footers use 4 / 8px less) |
  | `nav` / `tile` | 40 / 32px | 32 / 28px | sidebar entries and their icon tiles |
  | `section` | 24px | 16px | space between page sections, tab panels, page top padding (+8px) |

  Comfortable equals the look before density existed. Compact never takes a target under 24px
  (WCAG 2.2 target size); `lg` buttons and text keep their size. Use these utilities instead of
  fixed `p-5`, `gap-6` or `h-10` in shared components and page layouts.
- **Quiet accent:** `bg-accent-quiet` (accent at 12% on the surface) with `accent-hairline`, for
  the active tab, the active navigation row and selected tiles. It carries accent or primary text,
  never muted text.
- Cards are opaque `surface`; menus and dialogs use `surface-raised`; code, logs and dark-mode
  inputs use `inset`.

## Colours and re-branding

`tokens.css` replaces Tailwind's default palette with these scales (50-950):
`primary` (sky, `#75C0FF` at 400), `secondary` (navy: `#2B2D80` at 700, the dark surfaces at
800-975), `gold` (400, 600, 800), `neutral` (cool grey with a hint of navy), `danger`,
`warning`, `success` and `info`. Utilities such as `bg-red-500` therefore do not exist; use the
scales or, preferably, the semantic tokens below.

Components use **semantic tokens**, which switch with the theme:

| Utility suffix | Use |
| --- | --- |
| `canvas`, `surface`, `surface-muted`, `surface-raised`, `inset`, `row-hover` | Page background, cards and panels, subtle fills and hover, menus and dialogs, code/logs/dark inputs, table row hover |
| `fg`, `fg-muted` | Body text, secondary text |
| `border`, `border-strong` | Decorative hairlines; control outlines (3:1) |
| `ring`, `accent`, `accent-quiet`, `accent-hairline` | Focus ring; link and highlight text; the active row's tint and edge |
| `action`, `action-to`, `action-hover`, `on-action`, `action-edge` | Primary button: the gradient's ends and hover, its navy label, a 3:1 edge |
| `gold`, `gold-strong` | Highlights (borders, badges, icons, hover); gold as text only where it must carry meaning |
| `action-alt`, `on-action-alt` | Secondary (navy) button |
| `danger-solid`, `{info,success,warning,danger}-soft[-fg/-border]` | Danger button; status text colours |
| `{info,success,warning,danger}-wash`, `-line` | Notices: a 4% status wash and a hairline in the status colour |
| `mark`, `on-mark` | The brand mark's monogram fallback (when `public/brand-mark.svg` is missing) |
| `scrim` | Dialog and drawer backdrop |
| `--app-hero`, `--app-glow`, `--app-glow-gold` | Brand moments only: the Home hero and the sign-in glows |
| `--app-bar-from/-via/-to` | The top bar's gradient stops (same in both themes); a personal accent replaces `--app-bar-to` inline |

**Tints.** Each `.tint-<name>` class (`primary`, `secondary`, `neutral`, `info`,
`success`, `warning`, `danger`) sets five variables that components read with Tailwind's
`bg-(--tint-tile)` syntax: `--tint-fg`, `--tint-tile`, `--tint-soft`, `--tint-solid` and
`--tint-on-solid`. Badges and empty-state tiles use them; their values are mixed with the surface
colour (`color-mix`), so they stay opaque and testable. Use a status tint only for a status.

**Depth.** `shadow-float` (one soft shadow) on floating layers only; the workspace uses hairlines.

To re-brand an app, edit `src/app/brand.css`, the one file: the `primary`, `secondary` and `gold`
scales (all steps, light to dark) and the top bar's gradient stops. Primary buttons run from
`primary-400` to `primary-500` with `secondary-950` (navy) text; links use `primary-700` (light)
and `primary-400` (dark); focus rings `primary-600` / `primary-400`; the dark theme's surfaces are
`secondary-975` to `secondary-800`; the monogram fallback of the brand mark uses `secondary-700`
(`secondary-600` in dark mode) with white initials. Semantic variables (`--app-*`)
may also be overridden there in `:root, .light` or `.dark` blocks. The sign-in brand panel's words and the landing page live next to
it, in `src/app/brand.ts` (`AUTH_PANEL`, `LANDING`). Then run
`npm test`: `src/app/brand.test.ts` fails if the new colours break text or focus contrast.

**App icon and favicon.** The template ships a sample icon (a spiral galaxy in sky blue and gold on
a navy rounded square) in `frontend/public/`:

- `brand-mark.svg`: the `BrandMark` shown in the top bar, sidebar, sign-in and landing page. It is
  drawn edge to edge with rounded corners (`rx="14"` of 64). Delete it to fall back to a monogram
  of the app's initials on the mark colour.
- `favicon.svg`, with `favicon-32.png` and a 180px `apple-touch-icon.png` (a full square: iOS rounds
  it) as fallbacks, linked from `index.html`. They are the same drawing as `brand-mark.svg`.

They are static files: to re-brand, replace them, keeping the file names, and export both PNGs from
the SVG (any SVG renderer or a browser screenshot at 32 and 180px). Vite copies `public/` to the
root of `dist/`; the backend serves those files directly (not the SPA fallback) and the CSP's
`img-src 'self'` allows them.
## Theme

- Modes: light, dark and system. Signed in, the choice is part of the account's preferences
  (Personalize, below); the sign-in and other signed-out pages keep a local theme menu.
- **Dark is the default**: with nothing stored, and before preferences load, the app is dark.
  `index.html` ships `<html class="dark">` and `<meta name="color-scheme" content="dark light">`
  so even the first paint is dark. *System* still follows the operating system live.
- Stored in `localStorage` under `<short name>:theme`. The short name is the optional build-time
  variable `VITE_APP_SHORT_NAME`; without it the key is `andromeda:theme`. The backend's
  `shortName` cannot be used because the theme is applied before `/meta` loads. When storage is
  blocked the choice lasts for the page only.
- System mode follows `prefers-color-scheme` live.
- The local copy only avoids a flash before `/auth/me` answers; once signed in, the account wins.
  New accounts get the backend's preference default, which `CONTRACT.md` ?7 still gives as
  `system`; dark for new accounts needs that default changed on the backend (open with the backend
  owner).
- `main.tsx` sets the `dark` class on `<html>` before React renders (no flash, no inline script,
  so a strict Content-Security-Policy remains possible).
- Tailwind's `dark:` variant works (`.dark` on an ancestor), but components should prefer semantic
  tokens; a `.light` or `.dark` class on any element themes that subtree, which the gallery uses.

## Layout and navigation

The shell (`AppShell`) has one 56px top bar in the brand gradient (`topbar`: navy to sky, the same
in both themes; with a personal accent, ending in a dark shade of it, see Personalize) with white text: the menu button on small screens, the brand mark and app name,
then the navigation (top layout) or nothing (sidebar layout), then **Personalize** and the account
menu (**Change password**, **Signed-in devices**, **What's new**, **Help** and **Sign out**).
Inside the bar the `topbar` utility switches the text, focus-ring and hover tokens to values that
reach 4.5:1 (3:1 for the ring) on every stop of the gradient; hover darkens instead of lightening.
Menus and tooltips opened from the bar render in a portal and keep the page's theme. There is no
second bar. Navigation has sections **Main** and **Administration**: a full-height sticky sidebar
by default, or links in the top bar when the user picks *Top bar* in Personalize (`TopNav`: Main
entries as links, every other section as a menu); below `lg` both layouts use the drawer. Section
headers fold their section away (remembered as `<short name>:sidebar-closed-sections`). Each entry
has an icon in a tinted tile, one tint per section (`SECTION_ACCENTS`: Main primary,
Administration `companion`; an entry's `accent` overrides it while inactive); hovering rings the tile in gold. The
active entry, in every section, gets the soft accent fill, an accent bar, accent text, a solid accent tile
(`--app-tint-primary-solid`) and `aria-current="page"`. The **companion** tint (`.tint-companion`, nav only)
is a calm version of the accent: the same hue at half the chroma (`accent.ts`, `companionFor`), its
icon colour corrected to 3:1 against the tile and the sidebar surfaces; without a personal accent it
falls back to the brand `secondary` tile, so Brand looks as before. The sidebar footer shows the app version from `/meta` and the collapse
button. The sidebar collapses to a 64px icon rail on desktop (remembered as
`<short name>:sidebar-collapsed`); its list scrolls with a thin scrollbar and never scrolls
sideways, so icons are never cut off. A skip link leads to `#main`. Each page renders inside an
error boundary: a crash shows the 500 page in the shell, and navigating away clears it. The
sign-in and set-password pages, which have no shell, get the same boundary with the 500 page in the
sign-in frame (`<PageErrorBoundary standalone>`).

Modules and features add entries through their `nav` arrays (`FrontendModule.nav`, `FEATURE_NAV`).
Each entry is `{ label, path, icon?, section?: 'main' | 'admin', minRole?: 'USER' | 'ADMIN' | 'SUPER_ADMIN', accent?: Tint, description? }`;
`description` is the line shown on the entry's home-page quick-link card;
`section` defaults to `'main'` and entries without `minRole` are visible to every signed-in user.
Platform entries (Home and Control Center for ADMIN and above) use the same mechanism. Hiding an entry and
`RequireRole` (which shows the 403 page) are navigation aids only: the backend enforces access.
Disabled modules contribute nothing.

**Control Center** (`/admin`) brings together Users, System health and enabled administration
modules. Its sections are role-filtered: System health remains SUPER_ADMIN only. Existing section
URLs and query parameters remain valid. Module and feature navigation entries with
`section: 'admin'`, an `/admin/...` path and `minRole` of ADMIN or SUPER_ADMIN appear inside it; matching
routes remain responsible for their own authorization guards. Other contributions keep their
existing navigation and routes. Adding a section does not enable its module at runtime.

On viewports at least 640 CSS pixels wide and high, the Control Center keeps the shell and section
navigation in place while its content scrolls. In sidebar layout the app navigation becomes an
icon rail inside the Control Center, beside its contextual navigation; the saved sidebar preference
is unchanged elsewhere. Top-bar layout keeps the top navigation. Below `lg`, both layouts put
Control Center sections in the navigation drawer. Narrow or short viewports use normal page
scrolling to avoid clipping content.

System health's overview contains summaries; Health checks groups dependency checks and background
jobs, and Maintenance has its own section. Existing `?tab=...` links still open their corresponding
sections. The System health navigation group can be collapsed; direct section links open it. Control
Center page headers use the current accent. Users search updates after a typing pause and its row
actions are grouped in a menu. The maintenance message entered while the mode is off is a local draft, saved when the
mode is turned on; while on, **Update message** updates it without changing the mode.

**Browser tab titles** read `"{Page} · {App name}"` ("Users · Andromeda", "Sign in · Andromeda",
"Page not found · Andromeda"; nested pages from specific to general: "Passwords · Help ·
Andromeda"). `App.tsx` sets the app name from `/meta` (`setDocumentAppName`); until it loads the
title stays "Loading…". The shell gives every page the label of its navigation entry (exact path,
or the closest parent: `/requests/42` → "Requests"), so a module or feature page with a nav entry
needs nothing. A page without one, or with a more specific name, calls the hook with text from its
messages file:

```tsx
import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'

useDocumentTitle(TEXT.title) // one page; or [article.title, HELP_TEXT.title] from specific to general
```

A page's own title beats the nav fallback; when it unmounts the previous title comes back.
## Personalize: account preferences

The swatch button in the top bar opens **Personalize** (`platform/preferences`): theme, accent
(Brand, six curated palettes, or Custom with a colour picker and hex field), navigation layout and
density (Comfortable or Compact).
Preferences are saved on the account (`PUT /api/v1/auth/preferences`, `CONTRACT.md` section 7) and
follow the user to other browsers:

- Changes apply at once (optimistic) and roll back with a toast if saving fails. Rapid changes are
  merged; only the latest answer counts. The custom colour saves when typing pauses (400 ms).
- `main.tsx` applies a local copy (`<short name>:accent`, `<short name>:density`, and the theme key)
  before React renders, only to avoid a flash; after `/auth/me` the account wins. Signing out
  removes the accent and density copies, so the next person at the browser sees the defaults.
- `usePreferences()` gives `{ preferences, accent, update, saving }`; outside the provider it
  returns the defaults (brand, sidebar, comfortable).

**Accents** (`ui/theme/accent.ts`, maths in `ui/theme/color.ts`). An accent is derived from one
colour: an 11-step scale at fixed OKLCH lightness with the colour's hue, then per-theme roles
(button fill, hover, label, text, focus ring) corrected for contrast. The fill is moved to the
nearest lightness that reaches 3:1 against every surface it sits on (WCAG 1.4.11) with a white or
navy label at 4.5:1 (light fills always get navy text, as the brand does); the gradient's far end
is a shade towards the label that keeps 4.5:1; text and rings likewise reach 4.5:1 and 3:1, including on tinted tiles.
When the fill differs from the chosen colour in either theme, Personalize says **Adjusted for
readability** and shows the shades used. `applyAccent()` sets `--color-primary-*` and
`--accent-*-light|dark` on `<html>` through the CSSOM (allowed by the CSP); `tokens.css` maps them
onto `--app-action`, `--app-accent`, `--app-ring`, the primary tint and the chart series. The
top bar follows the accent too: `applyAccent()` also sets `--app-bar-to` (the far end; the navy
start and middle stay) from the accent's step 700, moved darker where needed so the bar's white text and its
near-white muted text reach 4.6:1 (the bar's hover and active washes only darken). Inline on
`<html>` they win over the brand stops in `tokens.css` and `brand.css`; the Brand accent removes
them, so the brand stops apply again. The secondary colours and the brand mark stay the brand's.

- Add or change curated palettes in `ACCENT_PALETTES` (an id and a base colour) and their names in
  `preferences.messages.ts`. The id is stored on the account; unknown ids fall back to the brand.
- `accent.test.ts` runs every palette and 250 random colours through the full token contrast matrix
  in both themes, the top bar's end included; keep it green.

## Home page (dashboard)

`DashboardPage` (`platform/dashboard`) shows:

- a hero, one of the two brand moments: "Good morning/afternoon/evening, {display name}" in the
  display face (by the browser's local time) on the surface with a starlight glow (`hero-glow`),
  the app name as an accent eyebrow with a gold icon, and today's date and the enabled modules
  beside it on wide screens. Hero text uses the primary text colour (muted text stays off glows);
- stat cards from `GET /api/v1/dashboard` (`data.cards[]`: `key`, `label`, `value`, `tone`,
  `description?`, `href?`) in a bento grid (`bento.ts`: balanced rows of up to three, one card
  wider, so every row is full). Cards are hairline cards with an icon picked by `key`;
  a `warning` or `danger` card with a value above zero gets a status dot, and a card with `href` is
  a link. Numbers count up once; the exact value is in screen-reader text. Loading shows
  skeletons, errors show an alert with **Try again** and the reference, and an empty list (users
  without administrative cards) shows a "You're all set" panel;
- quick links: a hairline card with an icon (gold on hover) for every navigation entry the user may
  open, except Home, with its `description`, in up to four columns.

Icons come from `PLATFORM_DASHBOARD_ICONS` plus each enabled module's `dashboardIcons`
(`FrontendModule.dashboardIcons: Record<cardKey, Icon>`) and the features' `FEATURE_DASHBOARD_ICONS`;
unknown keys get a chart icon. The
backend adds cards with `Registrar.add_dashboard_cards` (see `CONTRACT.md` section 6).

## How a module adds UI

The two template modules are the reference examples; copy their shape:

- `frontend/src/modules/audit/` - **Audit log** at `/admin/audit`: filters (Select, SearchInput,
  two DateInputs sent as local start-of-day `since` and next-day `until`), server-side pagination,
  a details Modal with a copyable request ID, and the server's 400 `AUDIT_INVALID_RANGE` shown on
  the date fields.
- `frontend/src/modules/email/` - **Email** at `/admin/email`: outbox DataTable with a status
  filter, "Retry" on failed rows through `useConfirm` and a toast, and a "Send test email" Modal
  whose 422 response is shown on the address field.

Each module folder has the same files:

| File | Role |
| --- | --- |
| `<name>.api.ts` | Typed calls with `api` and `unwrap` from `platform/api/client`; types from `schema.gen.ts` |
| `<name>.hook.ts` | `useQuery` for lists and details (filters and page in the query key, `keepPreviousData` for paging), `useMutation` for actions that invalidate the list; returns `remoteState()` |
| `<Page>.view.tsx` | The screen, built only from `@/platform/ui` |
| `<name>.messages.ts` | All user-facing text of the module |
| `<Name>Route.view.tsx` | `RequireRole` around the lazily loaded page, so its code downloads on first visit |
| `index.tsx` | The `FrontendModule`: `name` equal to the backend module name, `nav`, `routes`, `dashboardIcons` and optionally `retention` |

```tsx
export const auditModule: FrontendModule = {
  name: 'audit',
  nav: [{ label: AUDIT_TEXT.nav, path: '/admin/audit', icon: ClipboardDocumentListIcon, section: 'admin', minRole: 'ADMIN' }],
  routes: [{ path: 'admin/audit', element: <AuditLogRoute /> }],
  dashboardIcons: { failed_sign_ins_24h: ShieldExclamationIcon },
  retention: AuditRetentionPanel,
}
```

`retention` is a component shown in System health → **Retention** (SUPER_ADMIN) while the module
is on, for cleaning up the module's stored data. Build it from the platform's `PurgeFlow`
(below) and load it lazily (`AuditRetentionPanel` in `AuditRoute.view.tsx` wraps the lazy
`AuditRetention.view.tsx` in `Suspense`), so the flow's code downloads only when the tab opens.
Features cannot register one; their data housekeeping belongs in the app.

Register the module in `frontend/src/modules/index.ts` (`MODULE_CATALOG`); it appears only when
`/api/v1/meta` lists it. Test pages with `renderPage()` from `src/test/render.tsx` and the
`stubApi()` helpers; module visibility per role is tested in `src/app/modules.test.tsx`. App
features (`src/features/`) use the same pieces; see the next section.

## Adding a feature

A feature is the app's own business code, always on (no `/meta` switch). The template ships one
example, **Requests** (`frontend/src/features/requests/`, API in `CONTRACT.md` §9a): anyone
submits and cancels their own requests; administrators review everyone's and approve or reject
them, but never their own. Copy its shape, then delete it.

| File | Role |
| --- | --- |
| `requests.api.ts` | Typed calls and types from `schema.gen.ts`; `unwrapWithMessage` so toasts show the server's message |
| `requests.hook.ts` | List state in the address bar (`?scope=&status=&search=&page=`, so links open the right view), `useQuery` lists and detail, mutations that refresh the lists and the home page |
| `Requests.view.tsx`, `RequestDetail.view.tsx` | The list (tabs, filters, paging) and the detail page with its actions |
| `NewRequestDialog.view.tsx`, `DecisionDialog.view.tsx`, `RequestStatusBadge.view.tsx` | Form dialogs and the status pill |
| `requests.messages.ts` | All text and the error codes the screens map |
| `RequestsRoute.view.tsx` | Lazy-loaded route elements |
| `index.tsx` | The `FrontendFeature`: `nav`, `routes`, `dashboardIcons` |
| `requests.help.ts`, `requests.md` | Its help page |
| `requests.test.tsx`, `requests.detail.test.tsx`, `requests.test-data.ts` | Tests and their data |

Patterns worth copying:

- **Hints, not rules.** The server sends `canCancel`/`canDecide` per item and the screen shows only
  those actions; the "To review" tab follows the role. The server still checks everything.
- **Errors by code.** `REQUEST_NOTE_REQUIRED` and 422 field details go on the field;
  `REQUEST_NOT_PENDING`, `REQUEST_OWN_DECISION` and `REQUEST_NOT_FOUND` close the dialog, show the
  server's message and reload the request; a 404 page load shows a friendly not-found.
- **Drafts survive.** The new-request dialog stays mounted while closed, so closing it by mistake
  keeps what was typed.

Registration points (the only places outside the folder):

- `src/features/index.ts`: add the feature to `FEATURES`; `FEATURE_ROUTES`, `FEATURE_NAV` and
  `FEATURE_DASHBOARD_ICONS` are derived from it and composed in `src/app/routes.tsx`.
- `src/features/help.ts`: add its help page to `FEATURE_HELP` (merged by `src/help/pages.ts`, so the
  Markdown loads with `/help` only).

**Deleting the example** (frontend half; backend steps are in
`backend/app/features/requests/README.md`):

1. Delete `frontend/src/features/requests/` and `e2e/tests/requests.spec.ts`.
2. In `src/features/index.ts`, remove `import { requestsFeature } from './requests'` and
   `requestsFeature` from `FEATURES` (leaving `[]`).
3. In `src/features/help.ts`, remove `import { REQUESTS_HELP } from './requests/requests.help'` and
   `REQUESTS_HELP` from `FEATURE_HELP` (leaving `[]`).
4. Regenerate the API types after the backend removal (`npm run gen:api`), then run the frontend
   and e2e checks.

## Components

Core (`ui/core`)
- `Button` - `<Button variant="primary|secondary|outline|ghost|danger" size="sm|md|lg" icon={PlusIcon} loading>Save</Button>`; keep the text meaningful while loading (e.g. "Saving…").
- `ButtonLink` - a router `Link` styled as a button, for navigation.
- `IconButton` - `<IconButton icon={XMarkIcon} label="Close" />`; `label` is required and also shown as a styled tooltip (`tooltipPlacement`); `loading` swaps the icon for a spinner; `tooltip` (with `aria-disabled`) explains an unavailable action and is announced.
- `IconTile` - `<IconTile icon={InboxIcon} size="sm|md|lg" tint="success" />`; decorative icon in a soft tile, neutral unless it carries a status. For empty states and the landing tiles, not for navigation or cards.
- `BrandMark` - `<BrandMark name={appName} size="sm|md|lg" />`; the app icon from `public/brand-mark.svg`, or a monogram of the app name in the brand colour when that file is missing.
- `Card`, `CardHeader`, `CardBody`, `CardFooter` - `<Card><CardHeader title="Details" actions={…} /><CardBody>…</CardBody><CardFooter>{buttons}</CardFooter></Card>`; hairline card; `interactive` strengthens the edge on hover; `cardClasses()` styles a link as a card.
- `Badge` - `<Badge tone="success" dot>Active</Badge>`; pill in any tint. `<Badge highlight>New</Badge>` is the comet-gold "New" mark: a gold ring and dot with primary text (gold never colours text).
- `Alert` - `<Alert tone="danger" role="alert" title="Failed" reference={requestId} onDismiss={…}>…</Alert>`; a calm notice (4% wash, status hairline, icon); pass `role="alert"` or `role="status"` when it appears after an action; `reference` adds "Reference: …" with a copy button.
- `ErrorReference` - `<ErrorReference value={requestId} />`; "Reference: 4f1c2a9e…" with a copy button; the full value is read out and copied.
- `Modal` - `<Modal open onClose title description footer onSubmit busy>…</Modal>`; the centered focus card (16px corners, frosted backdrop): focus trap, Escape and backdrop close, focus returns to the trigger, animates in and out. With `onSubmit` the body and footer are one `<form>`, so a `type="submit"` footer button submits; `busy` keeps it open while saving. Put the primary action last in `footer` (it sits on the right). Create and edit forms belong in a Modal, not inline above a list.
- `Tabs` - `<Tabs label="Sections" tabs={[{ id, label, icon, content }]} />`; pill tabs in a rounded container (surface, hairline, 4px padding), each with an icon (16px solid heroicons) and a label. The selected tab is a soft accent pill with accent icon and text; the pill slides between tabs (`tabs.hook.ts` measures the tab; no slide under reduced motion, and the tab fills itself until layout is known). Headless UI gives `tablist`/`tab`/`tabpanel` roles, roving focus, arrow keys that wrap, and Home/End. It never shows a scrollbar: on narrow screens it scrolls sideways with faded edges (`data-overflow` says which). Inactive icons turn gold on hover.
- `Dropdown` - `<Dropdown trigger="Actions" items={[{ label, onSelect }, { label, to, badge: 'New' }, { label, description, disabled }, { separator: true }]} />`; `badge` is a short pill that is part of the item's name; `description` is a second line (e.g. why it is unavailable). `disabled` disables the trigger (e.g. while an export runs). `menuPanelClasses` and `menuItemClasses` style other Headless UI menus the same way.
- `Tooltip` - `<Tooltip content="More"><IconButton … /></Tooltip>`; supplementary text only. Rendered in a portal on `<body>` and kept inside the viewport, so table frames and scroll areas never clip it.
- `Spinner`, `Skeleton` - loading indicators announced as a status.
- `EmptyState` - `<EmptyState icon={InboxIcon} title="No records" description="One line why." action={…} />`; neutral tile unless `tint` says it is good or bad news.
- `PageHeader` - the page's single `<h1>`: `title` and one-line `description` on the left, `actions` (the primary action) on the right, optional `eyebrow` (breadcrumb).
- `CopyButton` - `<CopyButton value={requestId} label="Copy request ID" />`; icon button that copies to the clipboard and toasts "Copied" (or the failure).

Formatting (`ui/format.ts`): `relativeTime(iso)` ("3 minutes ago", via `Intl.RelativeTimeFormat`) and
`formatDateTime(iso)` in the user's locale, and `formatDate(iso)` for the calendar date only. Use them instead of ad-hoc date code.

Forms (`ui/forms`)
- `Field` - `<Field label="Email" hint="…" error={error} required><Input /></Field>`; wires `for`, `aria-describedby` and `aria-invalid`.
- `Input`, `Textarea`, `Select` (native, `options` prop), `DateInput` (native `type="date"`).
- `SearchInput` - controlled, `onSearch` debounced (300 ms), clear button.
- `Checkbox`, `RadioGroup` (fieldset + legend, optional `error` described on the group), `Switch` (immediate on/off settings).
- `OptionTiles` - native radios drawn as tiles with an icon or a `visual` (e.g. a colour swatch): `<OptionTiles legend="Theme" name="theme" value={v} onChange={set} options={[{ value, label, icon }]} columns={3} />`.
- `Input` takes an optional decorative `icon` shown inside the field, before the text (the sign-in form).
- `FormError` (`platform/auth/form.view.tsx`) shows a submit or load failure as a danger notice: pass `error` (any caught error: its message and request ID), `failure` (from `failureOf(error)`, kept in state) or `message` (a check made in the browser).

Rate limits and errors: `errorMessage()` (`platform/auth/form.ts`) turns any API error into user text.
A 429 becomes "Too many requests. Try again in N seconds." from `Retry-After`; nothing is retried
automatically. `errorCode()` gives the error code for mapping server errors to fields, and
`errorReference()` the request ID (`ApiError.requestId`: the envelope's `requestId`, else the
`X-Request-ID` header). `toastFailure(toast, error)` shows an error toast with that reference.
Wherever a request fails (error pages, toasts, form alerts) users see "Reference: abc123…" with a
copy button, to quote to support.

Feedback (`ui/feedback`)
- `useToast()` - `toast.success('Saved.')`, `toast.error(…, { reference })`, `toast.info(…)`; success and info auto-dismiss after 5 s, errors stay until dismissed; a dismissed toast animates out.
- `useConfirm()` - `if (await confirm({ title: 'Delete?', tone: 'danger', confirmLabel: 'Delete' })) …`; focus starts on Cancel.
- `ConfirmDialog` - the same dialog, controlled, for confirmations with a pending state.
- `ErrorBoundary` - `<ErrorBoundary fallback={({ reset }) => …} resetKey={key}>`; pages already get one from the shell.
- `SessionExpiryWarning` - `<SessionExpiryWarning open secondsLeft onStayIn onSignOut extendable endsAt onDismiss pending error />`. The alert dialog behind the session warning (see [Session expiry and other tabs](#session-expiry-and-other-tabs)); presentation only. `extendable={false}` (the absolute limit binds) replaces **Stay signed in** with **OK** (`onDismiss`, also Escape) and says when the session ends (`endsAt`). The countdown is in the dialog's description, read once when it opens, not a live region that speaks every second.

Data display (`ui/data-display`)
- `Stepper` shows an ordered sequence with a descriptive `label`, unique `steps`, a zero-based
  `currentIndex` and optional `complete` for the finished state. It indicates progress, not navigation.
- `CountSummary` displays labelled counts as a responsive definition list. Pass `items` with
  unique `label`, numeric `count` and optional `success` or `warning` tone.
- Use `DataTable`'s `loading` for the initial request and `updating` when keeping previous
  results during a refresh. The latter announces the update and marks the table busy. Disable
  paging and actions such as outbox retry while their previous results are shown.
- `DataTable` - hairline frame with a plain sticky header and rows of the user's density (`h-row`: 44px Comfortable, 36px Compact), hover rows; typed `columns` (`header`, `cell`, `sortable`, `sortValue`, `rowHeader`, `className`; hide secondary columns on phones with `max-sm:hidden` and friends), `rows`, `rowKey`, `caption`, `loading`, `empty`. Row actions: `rowActions={(row) => [{ label, icon, onSelect, disabled?, loading?, unavailable?, tone? }]}` with `rowLabel={(row) => name}` renders right-aligned icon buttons, and folds them into one "More actions for {name}" menu when the table would be wider than its frame or the frame is under 640px. `compactActions` always uses that menu (`unavailable` is the button's tooltip or the menu item's second line). `actions={(row) => …}` remains for actions that are not icon buttons. Without `onSortChange` it sorts rows itself; with `sort` + `onSortChange` it leaves order to the server. Sorted headers carry `aria-sort`. With `maxHeight` the table scrolls inside a focusable, named region. `virtualize={{ rowHeight }}` (with `maxHeight`) renders only the rows in view for thousands of rows: rows have that fixed height (keep cells to one line), the table keeps `aria-rowcount`/`aria-rowindex` and announces the row count in its caption, and the virtualizer (`@tanstack/react-virtual`) loads only for such tables. The gallery shows 10,000 rows; no production list needs it yet (they are paged on the server).
- `Pagination` - `<Pagination page totalPages total itemLabel={{ one: 'user', other: 'users' }} maxPage onPageChange />`, matching the API's page envelope.
- `Breadcrumb` - `<Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'Current' }]} />`.

Charts (`ui/charts`)
- `LineChart`, `AreaChart`, `BarChart` (`series`, `categories`) and `DonutChart` (`series`, `labels`), each with a required `title` (accessible name), `height` and optional `options` (typed Chart.js options for that chart type, merged at the top level over the themed defaults). A series may set `tone: 'danger' | 'warning' | 'success'` to draw in that status colour (the text-grade status token, so lines and bars reach 3:1), e.g. server errors next to requests.
- Built on Chart.js 4 and `react-chartjs-2` (both MIT). Chart.js loads on first chart render in its own chunk (about 205 kB, 71 kB gzip); a skeleton shows meanwhile. Only the controllers, elements, scales and plugins the wrappers use are registered, in `ChartCanvas.view.tsx`; another chart type must be registered there.
- Colours come from the `--app-chart-1..6` tokens (the accent and neutrals: a calm palette that follows the user's accent; use status colours only for series that are statuses) and the text and hairline tokens, are re-read when the theme changes, and follow `brand.css`. Axes are quiet: no axis lines, hairline horizontal grid, no points until hovered, category labels horizontal and thinned out to fit. Animation is off under `prefers-reduced-motion`; charts that redraw on a timer pass `options={{ animation: false }}`.
- The canvas is exposed as one image named by `title`; put the key numbers in nearby text or a table when users need exact values. System health puts each chart in a `<figure>` with its name as the caption and a summary sentence beneath (totals, peak and when).

Error pages (`platform/errors`)
- `ErrorPage` layout (a decorative `scene`, or an icon tile for app pages; the code, one `<h1>`, the explanation, actions, an optional live `status` note and an optional `reference`) plus `NotFoundPage` (catch-all route, inside the shell), `ForbiddenPage` (`RequireRole`), `ServerErrorPage` (page crashes; shows the crash report's reference; `standalone` outside the shell) and `ServiceUnavailablePage` (with `onBack`, it checks `/health/ready` every 5 seconds, on reconnect and when the tab becomes visible, and calls `onBack` once the server and its database answer; the startup error uses it to reload by itself after an outage). An ended session goes to sign-in with a notice, not to an error page. `standalone` pages, the startup error and the set-password and maintenance pages use the sign-in frame (`AuthLayout`).
- `ErrorScene` (`kind`: `lost` 404, `locked` 403, `broken` 500 and startup failure, `offline` 503, `maintenance`): inline SVG space scenes painted with semantic colours (`--app-accent` follows the personal accent, gold and the glow follow the brand), so they work in both themes, need no assets under the CSP, are `aria-hidden` and stand still under reduced motion. The gallery shows them all under **Error pages → Scenes**. The IIS kit has a static counterpart for when the app is not running: `deploy/server/offline.html`.
- `PageErrorBoundary` (`resetKey`, `standalone`) - the shell wraps every page in one; `/login` and `/set-password` use `standalone`. A crash is reported once (`kind: render`) and the 500 page shows its reference and **Try again**.

Deleting old data (`platform/system/PurgeFlow.view.tsx`)
- `PurgeFlow` - `<PurgeFlow title description review={Review} exports={(before) => [{ label, url }]} purge={(before, confirm) => Promise<string>} />`: three numbered steps (`aria-current="step"`, focus moves to each new step). **1** a cut-off date (today or earlier; midnight at the start of that day in the user's time zone, sent as ISO-8601 UTC). **2** `review`, a component given `{ before, onReady }` that shows what will go and calls `onReady(true)` when something will (Continue stays disabled otherwise), plus optional "export first" downloads. **3** type `DELETE` (the Delete button stays disabled until the exact word is typed); the server checks the word too. The result text shows as a success notice; a refusal shows the server's message and reference and stays on step 3. Used for log files and, through `FrontendModule.retention`, the audit trail.

Downloads (`platform/api/download.ts`)
- `downloadFile(url)` - for endpoints that return a file (`Content-Disposition: attachment`), such as the log and audit exports: it first makes one call through the API client so an expired access cookie is refreshed (a plain link cannot do that), then clicks a temporary same-origin `<a download>`. The browser streams the file; nothing is held in memory. Check a range or other input in the form first: a link saves an error answer as a file.
- `primeSession()` - the same refresh on its own, used before opening an `EventSource`.

## Browser error reports

`platform/errors/reporting.ts` sends browser errors to `POST /api/v1/client-errors` (`CONTRACT.md`
§6.4), where they are logged as `client_error` warnings:

- **Sources:** `main.tsx` calls `installErrorReporting()` for uncaught errors (`kind: error`) and
  unhandled promise rejections (`unhandledrejection`); the shell's page error boundary reports
  crashes (`render`) and shows the report's reference on the 500 page.
- **Content:** the message (500 characters at most), the stack (4,000), the page path **without
  query or fragment** (so search text and one-time tokens never leave the browser) and `appVersion`
  from `/meta`.
- **Limits:** identical errors (same kind, message and top stack frame) are sent once and share a
  reference; at most 5 reports per page load; an error raised while a report is being sent is never
  reported; `ResizeObserver` loop warnings and cross-origin "Script error." are ignored.
- **Transport:** plain `fetch` with `keepalive`, not the API client (no refresh, no reconnecting
  banner, no CSRF: the route is public). The report's `X-Request-ID` is a browser-chosen `web-…`
  ID, which the server logs as the line's request ID, so the reference on screen finds the line in
  System health → Logs.

## Web Vitals

`platform/vitals/vitals.ts` measures LCP, INP, CLS, FCP and TTFB with Google's `web-vitals`
library (Apache-2.0) and sends them to `POST /api/v1/client-metrics` (`CONTRACT.md` §6.6); System
health → Performance shows the 75th percentile per page.

- **Where:** `main.tsx` calls `installWebVitals()` once, so the sign-in page is measured too. It
  does nothing in tests (`import.meta.env.MODE === 'test'`) unless called with `{ force: true }`.
- **Pages are route patterns:** the app's router reports the matched pattern
  (`setVitalsRoute(routePatternOf(...))` in `App.tsx`), so `/requests/42?tab=x` is sent as
  `/requests/:id`; before the router starts, the bare path (never query or fragment). Each metric is
  attributed to the route it last changed on; the server normalises IDs again.
- **Sending:** the latest value of each metric is queued and sent when the page is hidden (tab
  switch, close, navigation away; `visibilitychange` and `pagehide` on `window`, after
  web-vitals' own listeners), in batches of at most 20, with `navigator.sendBeacon` and a
  `fetch(..., { keepalive: true })` fallback. Values are clamped to 0–600,000. Nothing in it can
  throw into the page. Same origin only, so the CSP's `connect-src 'self'` allows it.

## Operations pages and banners

- **System health** (`/admin/system`, `platform/system`, SUPER_ADMIN only; route behind
  `RequireRole`). Its contextual sidebar links to Overview, Health checks, Maintenance, Alerts,
  Performance, Errors, Logs, Backups and Retention. The open section is in the address
  (`?tab=alerts`, `?tab=logs&requestId=…`), so other screens and alert emails can link to it.
  Sections mount when opened and fetch the data they need.
  - **Overview:** an open-alerts banner linking to Alerts; the last 5 minutes' golden signals
    (requests per minute, error rate, p95 and Apdex rated Good above 0.85, Fair above 0.70, else
    Poor, the alert rule's limits) with the last hour beneath; version, uptime, environment and
    database; and summaries linking to health checks, maintenance and the latest backup. Metrics (`GET
    /admin/metrics`) are re-read every 15 s while the page is visible and at once when it becomes
    visible again; a metrics failure keeps the rest of the tab.
  - **Health checks:** dependencies (up or down, critical or optional, latency, when checked,
    **Check now**) and jobs (OK / Failing / Running / Not run yet).
  - **Maintenance:** the switch (confirmation before turning on) and message up to 500 characters.
  - **Alerts:** open (default) or all alerts, paged; severity, rule and subject, message, value,
    opened, last seen, status and who acknowledged; **Acknowledge** on open, unacknowledged
    alerts. A note says who gets alert emails, or that `APP_ALERT_EMAILS` and the email module are
    needed.
  - **Performance:** traffic per minute for the last hour (requests and server errors as bars,
    p50/p95 as lines), memory, CPU and connections/requests in progress from the monitor's
    samples, runtime facts, per-route timings (busiest first, p95 ≥ 1 s flagged "slow") and Web
    Vitals per page (p75 with a rating badge and the sample count; CLS to three decimals). Every
    chart has a summary sentence beneath. Numbers reset when the server restarts.
  - **Errors:** recent server errors; each request ID links to Logs filtered to that request, and
    can be copied.
  - **Logs** (`GET /api/v1/admin/logs`): filters for the minimum level (default info), text
    (debounced), request ID and number of lines; a table of time, level, event, request ID (click to
    filter by it), user and client IP when present, and a summary of the key fields (for
    `http_request`: method, route, status and duration). Select a row to open its details panel,
    with a readable traceback and copyable, syntax-coloured JSON. This is the viewer's response,
    not the original file line: additional fields are strings and can be truncated at 4,000
    characters. The details remain separate from the table (alongside it on larger screens,
    below it on small screens). The table pages 20 loaded lines at
    a time, not the full file history, and paging leaves the selected details open. Pages after the first
    hold a snapshot during live updates or refreshes; returning to page one shows the latest lines.
    Filters open as an overlay on small screens. At very short viewport heights, the page may
    still scroll so the controls and a usable log area remain accessible.
    Refresh, and optional auto-refresh every 10 s while the tab is open. **Live** follows the log
    over Server-Sent Events (`liveLogs.hook.ts`, `EventSource` with the session cookie, after a
    session refresh): new lines go on top (at most 500 kept; the tab's filters apply), **Pause**
    holds them back and counts them, and the stream reconnects when the server ends it. With no
    `ready` frame within 5 s (IIS ARR buffering) or after 3 failed connections it polls every 5 s
    instead and says so calmly. **Export** downloads lines between two local times (sent as UTC)
    at a minimum level as CSV or JSON Lines. Without `APP_LOG_DIR` the tab explains that the
    server logs to its console only.
  - **Backups:** list, "Back up now" (the server's message, including `BACKUP_BUSY` and 429, is
    toasted and the button stays usable), and the restore steps with a copy button and the warning
    that everyone must sign in again.
  - **Retention:** the log files (active one marked), "Delete old log files" as a `PurgeFlow`
    (rotated files last written before the cut-off; export first as CSV or JSON Lines), and each
    enabled module's `retention` panel (the audit module's: count, export CSV or Excel up to the
    cut-off, purge).

  Lazy-loaded (`app/lazyPages.view.tsx`).
- **Signed-in devices** (`/account/sessions`, `platform/sessions`, every user, from the account
  menu). `describeUserAgent()` turns the User-Agent into "Edge on Windows" style labels ("Unknown
  browser" as fallback). `SessionList`/`SessionRow` are shared with the Users screen's **Sessions**
  dialog (administrator signs a user out everywhere). `CURRENT_SESSION` / `SESSION_NOT_FOUND` answers
  mean the list was stale: an info toast, then the list reloads.
- **Maintenance** (`platform/maintenance`). State starts from `/meta`, switches on when any call
  answers 503 `MAINTENANCE`, and re-reads `/meta` every 30 s while on. Signed-in USERs get the
  full-page `MaintenancePage` (AuthLayout, message, since, Check again, Sign out) and return by
  themselves; ADMIN/SUPER_ADMIN keep working under a `MaintenanceBanner` (links to Maintenance for
  SUPER_ADMIN). The sign-in page shows `MaintenanceSignInNotice`; a refused sign-in shows the
  server's message once. `/set-password` shows the server's message (links are closed to everyone
  during maintenance).
- **Reconnecting banner** (`platform/connection`). A network failure or 502/503/504 that is not
  `MAINTENANCE` shows a non-blocking "Reconnecting…" notice (always-present `role="status"`);
  `/api/v1/health/ready` is polled every 5 s (and checked at once on reconnect or when the tab
  becomes visible) and the notice goes when the server and its database answer. Failed requests are
  not retried: users repeat their action. The API client exposes this through `onConnectionProblem()`
  and `onMaintenance()`; features do not need to do anything.

## Server data (TanStack Query)

Lists and details load through `@tanstack/react-query`; `platform/api/client.ts` stays the only
HTTP layer (typed calls, CSRF, the single 401 refresh, maintenance and reconnecting signals).

- **Keys** start with the feature: `['users', 'list', { page, search }]`, `['audit', 'events', …]`,
  `['email', 'outbox', …]`, `['dashboard']`, `['sessions', 'mine' | 'user', id]`,
  `['system', 'status' | 'backups' | 'log-files']`, `['system', 'logs', filters]` (auto-refresh with `refetchInterval`), `['system', 'metrics']` (every 15 s, not while hidden), `['system', 'alerts', status, page]`. Each hook exports its root key for invalidation.
- **Hooks** return `remoteState(query)` (`loading` / `error` / `ready` with `data` and `updatedAt`),
  so views keep one render shape. Paged lists use `placeholderData: keepPreviousData`: the current
  rows stay while the next page loads (`updating` is true meanwhile).
- **Mutations** use `useMutation` and invalidate their feature's key on success (sessions on
  settle, because a "not found" answer also means the list changed).
- **Defaults** (`createAppQueryClient`): HTTP errors are never retried (4xx will not change; 401 is
  the client's; 502-504 and 503 `MAINTENANCE` drive the reconnecting banner and maintenance page);
  a network failure is retried once; mutations never; no refetch on window focus.
- **Per user**: `SessionQueryProvider` gives every signed-in user (and the signed-out state) a new
  cache, created during render when the user changes, so no data from the previous account renders.
  A 403 `FORBIDDEN` from any query or mutation refreshes the current user (roles may have changed).
- **Not in Query**: `/meta` (bootstrap, before any provider), `/auth/me` (the session state machine)
  and the set-password link check (its token is a secret and must not sit in a cache key).
- **Tests**: `renderPage()` wraps pages in a fresh `createTestQueryClient()` (`retry: false`); app tests
  use the real provider.

## Sign-in and the pages around it

`AuthLayout` (`platform/auth`) is the frame of the sign-in page, set password, the forced password
change, the maintenance page, the startup error and standalone error pages. From `lg` (1024px) it
splits the screen, adapted from DIANA's sign-in:

- **Brand panel** (left, `<header>`, the `brand-panel` utility): the top bar's gradient (a personal
  accent changes only its far end, as on the bar) with faint stars, a starlight and a gold glow,
  and two faint orbit rings; on it, in white, the app icon, the app's name and a tagline, with a
  small footer line at the bottom. It takes the room the form column leaves.
- **Form column** (right, `<main>`, `clamp(26rem, 30vw, 36rem)`, so about 70/30 from 1366px to
  1920px and never narrower than 26rem): the theme menu at the top, the content left-aligned on the
  `auth-glow` background, no card. An optional `aside` (password tips on the forced password change
  and set password) sits under the form in a frosted box.
- **Narrow screens:** the panel becomes a band on top (icon and name; the tagline from 640px; no
  footer) and the form follows.

The tagline and footer are app-owned: `AUTH_PANEL` in `src/app/brand.ts` (`{ tagline?, footer? }`),
provided once by `App` through `AuthPanelContext` (`platform/auth/authPanel.ts`), since the platform
cannot import the app. Without it the panel shows only the icon and the name; the startup error,
which renders before the app's name is known, shows only the icon. The panel's white text is
covered by the top bar's contrast checks: it uses the same stops and keeps the text on the navy side.
`AuthHeading` gives the large title, the app line and short help.

- **Sign-in:** "Welcome back", "Sign in to {app}", fields with leading icons and one strong button.
  A 429 turns the button into a countdown ("Try again in 12 s") from `Retry-After`; a wrong
  password shakes the form gently (`motion-safe` only) and selects the password to retype;
  maintenance shows a calm notice. Errors carry their reference.
- **About link:** when the app has a landing page, a small "About {app}" link under the form leads
  back to it.
- **Notices:** above the form, an info notice (`role="status"`) says why the user is here: "Your
  session has ended. Sign in again to continue." after a session ended (expired, or the server
  answered 401), or "You signed out in another tab." Nothing shows on an ordinary visit, and a
  sign-in error replaces the notice.

### Landing page (on by default)

An app has a public landing page at `/welcome` (`platform/landing`). The template ships it **on**
with neutral sample content: `LANDING` in `src/app/brand.ts` is a sample `LandingConfig` (a
generic headline and text, three sample tiles and `showWhatsNew`). Rewrite it for the app, or set `LANDING = null` to switch it off:
then `/welcome` is not registered (it falls to the usual sign-in redirect or not-found page), a
signed-out `/` and a deliberate sign-out go straight to `/login`, and sign-in shows no About link.

- **Configure it** with `{ headline, text, tiles, showWhatsNew }` (documented in the file's
  header; each tile is a `LandingTile`: `{ title, text, icon }`).
  `App` passes it to `buildRoutes(meta, catalog, landing)`; tests pass their own through
  `<App landing={…} />`. Test helpers `findSignedOutHome()` and `continueToSignIn()`
  (`src/test/account.ts`) follow whichever `LANDING` the app has, so tests survive switching it.
- **What it shows:** the brand mark and app name, a hero (the Home `hero-glow` on the sign-in
  `auth-glow` page) with the headline, the text and a strong **Sign in** button to `/login`, the
  tiles on every screen size and, with `showWhatsNew`, the latest released version from
  `CHANGELOG.md` (version, date and its first four entries with their kind); without it, a
  decorative constellation around the brand mark. The theme menu stays available. Full width,
  capped at 1920px like other pages; the route is lazy-loaded with the changelog.
- **Redirects:** a signed-out visit to exactly `/` and a deliberate sign-out go to `/welcome`; deep
  links still go to `/login` with the remembered page, so signing in returns there. A signed-in
  visitor to `/welcome` goes to `/`.
- **What stays private:** everything else. The page calls only the public `/meta` and the session
  probe `/auth/me` (both made by every page); it reads nothing behind sign-in. Write only content
  meant for anyone who can reach the address. Hiding pages is not security: the server enforces it.
- Web Vitals from `/welcome` are reported like the sign-in page's (route pattern `/welcome`).

## Session expiry and other tabs

The current user carries `session: { idleExpiresAt, expiresAt }` (CONTRACT.md "Sessions and
refresh"). Auth state keeps the latest deadlines from `/auth/login`, `/auth/me`, `/auth/refresh`
and every other route that returns the current user.

- **Warning** (`platform/auth/SessionExpiry.view.tsx`, `sessionExpiry.hook.ts`): the session ends
  at the earlier of the two deadlines. `SESSION_WARNING_LEAD_SECONDS` (60) before that,
  `SessionExpiryWarning` opens with a countdown. **Stay signed in** calls `extendSession()` (the
  client's single-flight refresh, shared with the automatic 401 refresh); a 401 ends the session,
  any other failure (429, network) keeps the dialog with an error. When `expiresAt <=
  idleExpiresAt` the absolute limit binds: the dialog says the session cannot be extended and when
  it ends, with **OK** instead of Stay signed in. At the deadline the tab ends the session itself
  (reason `ended`: `/login` with the ended notice and the remembered page). Timers are
  `setTimeout`s (no polling between warnings) and are re-checked when the tab becomes visible.
- **Activity renews** (`useActivityRenewal`): while signed in, `pointerdown`, `keydown`, `wheel`
  and `touchstart` call `extendSession()` quietly, at most once per `ACTIVITY_RENEWAL_INTERVAL_MS`
  (60 s, restarted by every session change, including other tabs' refreshes). It is off while the
  warning shows (the user must answer it) and when the absolute limit binds. Pointer movement
  alone does not count.
- **Every refresh counts:** `onSessionRefreshed` in `platform/api/client.ts` reports each
  successful refresh, automatic or explicit (including the 30-second grace answer, which also
  returns the user), so the deadlines and the warning stay accurate.
- **Clock skew:** server deadlines are compared with the device clock. A clock that is behind
  warns late (the server's 401 still ends the session); one that is ahead warns early. A deadline
  already past when it arrives is treated as skew and ignored rather than ending a live session.
- **Other tabs** (`platform/auth/crossTab.ts`): a `BroadcastChannel` named `{shortName}:auth`
  (`localStorage` `storage` events where it is missing; the entry is removed at once). Messages
  are only `signed-out`, `signed-in` (user ID) and `refreshed` (user ID and deadlines), never
  tokens or names. Signing out in one tab signs out the others (reason `other-tab`: `/login` with
  "You signed out in another tab."); a sign-in elsewhere moves tabs on sign-in or the landing page
  into the app; a **different** user signing in elsewhere resets this tab (passing through
  signed-out, so `SessionQueryProvider` drops the old cache) and adopts the new user at Home; a
  `refreshed` message updates the deadlines, closing the warning in every tab.
- **Not security:** these keep the UI honest; the server enforces every session limit.

## Signing in: return address

After sign-in the app returns to the page that sent the user to `/login` (kept in router state).
`safeReturnTo()` (`platform/auth/returnTo.ts`) accepts only a same-origin path: one leading `/`,
not `//` or `/\`, no control characters, whitespace or backslashes (browsers drop tabs and
newlines, turning `/\t/evil.example` into `//evil.example`), and it must still resolve to this
origin. Anything else goes to `/`. Tested in `returnTo.test.ts`, `DataLayer.test.tsx` and e2e.

## Help

`/help` (account menu → **Help**) is searchable, role-aware help built from Markdown in
`frontend/src/help/` (app-owned content):

- Add `<slug>.md` starting with `# Title`, and an entry in `src/help/pages.ts` with a one-line
  `summary`, an optional `minRole` (hides administrator topics) and an optional `module` (shown only
  while that backend module is enabled). Hiding is a convenience; the pages hold no secrets.
- A feature keeps its help page in its own folder and lists it in `FEATURE_HELP`
  (`src/features/help.ts`): a `HelpSource` with `slug`, `summary` and the Markdown (`?raw` import).
- Search runs in the browser over titles, summaries and text: every word must match, title hits
  rank first, results show highlighted snippets, and the opened page marks the words too. `/`
  focuses the search box; arrow keys move between it and the results; Escape clears it.
- Keep pages short and true to the screens: name buttons as they appear, say "by default" for
  numbers an operator can change, and update a page when its screen changes.

## What's new

`/whats-new` (account menu) is a release timeline built from the app's root `CHANGELOG.md`
(`platform/whatsnew`):

- **Parser** (`changelog.ts`, `parseChangelog`): one release per `## [version] - YYYY-MM-DD`
  heading with its `### Added/Changed/Deprecated/Removed/Fixed/Security` sections and list entries
  (indented lines continue an entry). The preamble, link definitions and empty releases (a bare
  *Unreleased*) are dropped. It is forgiving: headings without brackets or dates, other dashes,
  `[YANKED]`, unknown section names and entries outside a section still show; an impossible date
  reads as undated; repeated versions get distinct addresses.
- **Addresses:** each release is `/whats-new/<version>` (`/whats-new/unreleased` for the
  unreleased section); `/whats-new` opens the newest release. An unknown version says so and links
  to the latest. The panel has **Older** and **Newer** links.
- **Rail** (`ReleaseRail.view.tsx`): sticky beside the notes on wide screens, a disclosure at the
  top on small ones. Releases are grouped by year and month on a connecting line, each with its
  date and coloured dots for its kinds of change (their names are read out; a legend explains the
  colours), and a search over versions, dates and text.
- **Panel** (`ReleasePanel.view.tsx`): version, date, and **New since your last visit** (gold
  `Badge highlight`) for releases after the version this browser last opened (on a first visit,
  the newest). Each section has a coloured badge (`KIND_TINTS`) and its entries sit on a
  dot-and-line timeline; entries over 280 characters or three lines fold with **Show more**.
- **Seen state:** the account menu shows a gold dot and a **New** item until the user opens the
  notes for the current `meta.version`; the seen version is kept per browser
  (`<short name>:whats-new-seen`).
- **Source:** the file is read at build time by the `app-changelog` plugin in `vite.config.ts` as
  `virtual:app-changelog` (a virtual module rather than `?raw`, so the dev server never has to serve
  files outside `frontend/`). `APP_CHANGELOG_FILE` (a path relative to `frontend/`) swaps in another
  file at build time: the e2e suite uses `src/test/fixtures/CHANGELOG.fixture.md`, a made-up history
  of four releases. The template's own `CHANGELOG.md` holds user-facing notes of the template's
  history (0.1.0 to 0.3.0) as sample content; a new app replaces them with its own.

Write entries for users, in Keep a Changelog sections.

**Markdown** (help and changelog) is rendered by `MarkdownContent` (`platform/content`) on
`react-markdown`: elements, never `innerHTML`; raw HTML is dropped; URLs are sanitised; in-app links
use the router, web links open in a new tab, repository-relative links become plain text. It is
loaded only with those pages.

## Bundles and code splitting

- Lazy routes: Users, System health, Signed-in devices, Help, What's new, the landing
  page, module and feature pages
  and the development gallery (`app/lazyPages.view.tsx`, module and feature `*Route.view.tsx`). Home, sign-in and the
  forced password change stay in the main chunk because they are the first screens.
- Vendor chunks (`vite.config.ts`, `codeSplitting.groups`): `react`, `router`, `headlessui`
  (with Floating UI and React Aria) and `tanstack-query`. They change less often than app code, so
  browsers keep them cached across releases. Chart.js, the Markdown renderer and the virtualizer stay
  in the lazy chunks that use them.
- Keep every chunk under Vite's 500 kB warning; check `npm run build` output when adding a library.

## Gallery

Run `npm run dev` and open `/dev/ui` while signed in. It shows every component in a light and a
dark panel, plus overlays, charts, error pages and every motion utility (Motion, with **Replay**). The route exists only when
`import.meta.env.DEV` is true and is lazy-loaded, so production builds contain neither the route
nor the gallery code.

## Security headers: CSP rules for frontend code

The backend sends this Content-Security-Policy on every response, including the built app:
`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self';
connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`.
Frontend code must work under it:

- **No inline scripts or styles in HTML.** `index.html` holds only the Vite entry `<script src>`,
  the stylesheet link and static attributes (`<html class="dark">`, the `color-scheme` meta). Do not add `<script>…</script>`, `<style>`, `style="…"` attributes or
  `on…=` handlers to it. Work that must run before React (such as applying the theme class) goes in
  `main.tsx`.
- **No `<style>` elements at runtime**, and no libraries that inject them. React `style={{…}}` props
  are fine: they are set through the DOM (CSSOM), which the policy allows. Headless UI, Floating UI
  and Chart.js 4 only use the DOM and are verified under the policy.
- **No `eval`, `new Function` or string `setTimeout`.** Pick libraries that avoid them.
- **Self-host everything.** Fonts (`src/assets/fonts`, see Type), icons (inline SVG from
  `@heroicons/react`) and images ship in the build; no CDNs, web fonts or remote images. Images may
  also be `data:` URIs.
- **Same-origin API only** (`connect-src 'self'`), through `platform/api/client.ts`. The few
  same-origin requests outside it are allowed by the same rule: browser error reports and Web
  Vitals (`fetch`/`sendBeacon`), the live log (`EventSource`), and file downloads (a link, which is
  a navigation rather than a fetch). The e2e suite exercises all of them under the policy.
- **Tokens in fragments.** One-time links carry their token in the URL fragment
  (`/set-password#token=…`), which browsers never send to servers. The page reads it once, removes
  it with a history replace and sends it only in a POST body.

The e2e suite (`e2e/tests/fixtures.ts`) fails any test whose page reports a CSP violation, so run
`cd e2e; npx playwright test` after adding a dependency that touches the DOM. Treat a violation as a
frontend bug; do not relax the policy.

## Accessibility rules

- Contrast: text at least 4.5:1, focus rings and control boundaries at least 3:1, in both themes.
  `platform/ui/theme/contrast.test.ts` and `app/brand.test.ts` compute the key pairs (136 per theme,
  plus 21 for the top bar): text, links and focus rings on every surface (including the brightest
  point of the glows, the inset and the notice washes), the top bar's text, ring and hover washes
  on each gradient stop, gold marks on surfaces and gold-strong as text,
  control outlines and button edges on every control surface, labels on filled buttons, status
  text on its wash, the brand mark's initials, the chart series and every tint's text on its tile
  and soft fill. `color-mix(in srgb …)` tokens are resolved in the test, so keep mixes that text
  sits on opaque (mix with a surface, not `transparent`; only the decorative glows, the dark
  hairline and the top bar's washes are translucent, and the bar's washes are composited onto each
  stop in the test). White text on the brand light blue fails (about 2:1); use the navy `on-action`
  text. Muted text is not used on the accent fill or the glows (about 4.2-4.5:1 in dark mode).
- Focus: every focusable element gets a 2 px ring in the `ring` colour (`base.css`). Dialogs trap
  focus, close on Escape and return focus to their trigger.
- Labels: every control has a visible label (`Field`, `Checkbox`, `Switch`) or, for icon-only
  buttons, a `label`. Charts need a `title`. Tables need a `caption` (may be visually hidden).
- Announcements: toasts use live regions that are always present; errors are assertive.
- Motion: under `prefers-reduced-motion` transitions finish at once, entrances become a short
  fade and feedback, loaders and decorations stand still (`motion.css`); count-ups and staggers
  are skipped in JS; the sign-in shake only runs with `motion-safe`. Under `prefers-reduced-transparency` frosted
  layers use their solid surface.
- Targets: buttons are at least 32px Comfortable and 28px Compact, and small icon controls (copy,
  dismiss) 24px, in both densities (WCAG 2.2).
- Do not rely on colour alone: the active sidebar entry is also bold and `aria-current="page"`;
  statuses are written in their pills.
