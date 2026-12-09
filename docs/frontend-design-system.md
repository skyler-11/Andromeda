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

Files follow the repository layering: `*.view.tsx` render, `*.hook.ts` hold state and context,
plain `*.ts` hold helpers and styles. Default component text is in `ui/ui.messages.ts`; error page
text is in `errors/errors.messages.ts`.

## Visual language

- **Depth over borders.** Cards are `rounded-2xl` with a layered shadow (`elevate-sm` to
  `elevate-2xl`). Shadows are stronger in dark mode and carry a faint top highlight, and dark
  surfaces step up in lightness: page (`canvas`) < card (`surface`) < menu and dialog
  (`surface-raised`).
- **Brand gradient.** The top bar, sign-in panel and brand mark use the navy-to-blue
  `--app-header-from` / `--app-header-to` gradient with white text. The page carries a soft
  wash of the brand colours in two corners (`--app-canvas-glow`).
- **Tints.** Icons sit in rounded tiles tinted with an accent hue (`IconTile`); badges, stat
  cards and navigation use the same seven tints: `primary`, `secondary`, `neutral`, `info`,
  `success`, `warning`, `danger`.
- **Motion, moderate and optional.** Pages fade and slide in on route change (`animate-page-in`);
  menus, dialogs and tooltips scale in (`animate-pop-in`); toasts rise in; the drawer slides in;
  interactive cards lift on hover; skeletons pulse; stat numbers count up once. Durations and
  easings come from the motion tokens below. All of it is switched off under
  `prefers-reduced-motion` (CSS rule in `base.css`; the count-up checks the media query).
- **Type.** Inter (variable, SIL Open Font License 1.1) is self-hosted from
  `@fontsource-variable/inter`; only the latin file (about 48 kB) is bundled, declared in
  `base.css`. Page titles are bold with tight tracking.

## Motion tokens

Three durations and one easing per direction, as CSS variables and Tailwind utilities (`tokens.css`):

| Use | Duration | Easing | Utilities |
| --- | --- | --- | --- |
| State changes (hover, colour, size) | `--motion-standard` 200 ms | `--ease-standard` | `transition`, `transition-colors` (default), `duration-standard`, `ease-standard` |
| Something appears | `--motion-enter` 300 ms | `--ease-enter` (decelerate) | `duration-enter`, `ease-enter`; `animate-page-in`, `-pop-in`, `-toast-in`, `-fade-in`, `-drawer-in` |
| Something leaves | `--motion-exit` 200 ms | `--ease-exit` (accelerate) | `duration-exit`, `ease-exit`, `animate-fade-out` |

Do not write `duration-150` or `ease-out` in components; `transition` without a duration already
uses the standard token. Under `prefers-reduced-motion` every animation and transition is cut to
near zero.

## Surfaces and spacing

- **Page gutters:** `PAGE_GUTTERS` (`px-4 sm:px-6 lg:px-8`, from `@/platform/ui`) on the top bar,
  the top navigation, banners and page content, so their edges line up.
- **Quiet accent surface:** `surface-accent` (accent at about 8% on the surface, with a 20% hairline
  border colour; add `border`) for callouts that belong to the accent, such as the selected
  Personalize tile or the readability note.
- **Glass surface:** `surface-glass` (surface at 95% with `backdrop-blur-sm`) for surfaces that
  float over content: the sidebar, the top navigation bar and the Personalize panel.
- Cards stay opaque `surface` with elevation; menus and dialogs use `surface-raised`.

## Colours and re-branding

`tokens.css` replaces Tailwind's default palette with these scales (50-950):
`primary` (brand `#75C0FF` at 400), `secondary` (brand `#2B2D80` at 700), `neutral`, `danger`,
`warning`, `success` and `info`. Utilities such as `bg-red-500` therefore do not exist; use the
scales or, preferably, the semantic tokens below.

Components use **semantic tokens**, which switch with the theme:

| Utility suffix | Use |
| --- | --- |
| `canvas`, `surface`, `surface-muted` | Page background, cards and panels, subtle fills |
| `fg`, `fg-muted` | Body text, secondary text |
| `border`, `border-strong` | Dividers; control outlines (3:1) |
| `ring`, `accent` | Focus ring; link and highlight text |
| `action`, `on-action`, `action-edge` | Filled primary button: light-blue fill, navy text, darker edge |
| `action-alt`, `on-action-alt` | Secondary (navy) button |
| `selected`, `on-selected` | Active navigation entry |
| `danger-solid`, `{info,success,warning,danger}-soft[-fg/-border]` | Danger button; alerts and toasts |
| `surface-raised` | Menus, dialogs, popovers (lighter than cards in dark mode) |
| `on-header` and `--app-header-from/-to` | White text on the brand gradient; the gradient ends |
| `table-head`, `row-hover` | Tinted table header row; row hover |
| `--app-hero-from/-to`, `--app-canvas-glow[-alt]`, `--app-display-from/-to` | Home banner, page wash, large decorative numerals |

**Tints.** Each `.tint-<name>` class (`primary`, `secondary`, `neutral`, `info`,
`success`, `warning`, `danger`) sets five variables that components read with Tailwind's
`bg-(--tint-tile)` syntax: `--tint-tile` (tinted fill), `--tint-fg` (icon/text on it),
`--tint-soft` (lighter fill, e.g. the active nav row), `--tint-solid` and `--tint-on-solid`
(filled tile of the active entry). Their values live in `--app-tint-<name>-*` per theme and are
mixed with the surface colour (`color-mix`), so they stay opaque and testable.

**Elevation.** Utilities `elevate-sm`, `-md`, `-lg`, `-xl`, `-2xl` apply
`--app-shadow-*`. Cards use `md` (`xl` on hover when interactive), menus `xl`, dialogs `2xl`.

To re-brand an app, edit `src/app/brand.css`: replace both `primary` and `secondary` scales (all
steps, light to dark). Filled buttons use `primary-400` with `secondary-700` text; links use
`primary-700`; focus rings use `primary-600` (light) and `primary-400` (dark). Semantic variables
(`--app-*`) may also be overridden there in `:root, .light` or `.dark` blocks, including the top-bar
gradient ends `--app-header-from` and `--app-header-to`, which must keep white text at 4.5:1 (the
light theme's end is `#2677c2` rather than the brighter `#75c0ff` for that reason). Then run `npm test`:
`src/app/brand.test.ts` fails if the new colours break text or focus contrast.

## Theme

- Modes: light, dark and system. Signed in, the choice is part of the account's preferences
  (Personalize, below); the sign-in and other signed-out pages keep a local theme menu.
- Stored in `localStorage` under `<short name>:theme`. The short name is the optional build-time
  variable `VITE_APP_SHORT_NAME`; without it the key is `andromeda:theme`. The backend's
  `shortName` cannot be used because the theme is applied before `/meta` loads. When storage is
  blocked the choice lasts for the page only.
- System mode follows `prefers-color-scheme` live.
- The local copy only avoids a flash before `/auth/me` answers; once signed in, the account wins.
- `main.tsx` sets the `dark` class on `<html>` before React renders (no flash, no inline script,
  so a strict Content-Security-Policy remains possible).
- Tailwind's `dark:` variant works (`.dark` on an ancestor), but components should prefer semantic
  tokens; a `.light` or `.dark` class on any element themes that subtree, which the gallery uses.

## Layout and navigation

The shell (`AppShell`) has a gradient top bar (menu button on small screens, brand mark and app
name, the **Personalize** button, and the account menu with **Change password**, **Signed-in
devices**, **What's new**, **Help** and **Sign out**) that gains a shadow once the page scrolls,
and navigation with sections **Main** and **Administration**: a left sidebar by default, or a
bar under the header when the user picks *Top bar* in Personalize (`TopNav`: Main entries as
links, every other section as a menu; below `lg` both layouts use the drawer). Section
headers fold their section away (remembered as `<short name>:sidebar-closed-sections`). Each entry
shows its icon in a tile tinted with the section's accent (Main: `primary`, Administration:
`secondary`); the active entry gets a tinted row, a filled tile, an accent bar and
`aria-current="page"`. The sidebar footer shows the app version from `/meta` and the collapse
button. The sidebar collapses to icons on desktop (remembered as
`<short name>:sidebar-collapsed`) and becomes a drawer below the `lg` breakpoint. A skip link
leads to `#main`. Each page renders inside an error boundary: a crash shows the 500 page in the
shell, and navigating away clears it.

Modules and features add entries through their `nav` arrays (`FrontendModule.nav`, `FEATURE_NAV`).
Each entry is `{ label, path, icon?, section?: 'main' | 'admin', minRole?: 'USER' | 'ADMIN' | 'SUPER_ADMIN', accent?, description? }`;
`accent` (any tint) overrides the section's accent for that entry (`SECTION_ACCENTS` in
`platform/layout/nav.ts` maps sections to accents; unknown sections fall back to `neutral`), and
`description` is the line shown on the entry's home-page quick-link card;
`section` defaults to `'main'` and entries without `minRole` are visible to every signed-in user.
Platform entries (Home; Users for ADMIN and above) use the same mechanism. Hiding an entry and
`RequireRole` (which shows the 403 page) are navigation aids only: the backend enforces access.
Disabled modules contribute nothing.

## Personalize: account preferences

The swatch button in the top bar opens **Personalize** (`platform/preferences`): theme, accent
(Brand, six curated palettes, or Custom with a colour picker and hex field) and navigation layout.
Preferences are saved on the account (`PUT /api/v1/auth/preferences`, `CONTRACT.md` section 7) and
follow the user to other browsers:

- Changes apply at once (optimistic) and roll back with a toast if saving fails. Rapid changes are
  merged; only the latest answer counts. The custom colour saves when typing pauses (400 ms).
- `main.tsx` applies a local copy (`<short name>:accent`, and the theme key) before React renders,
  only to avoid a flash; after `/auth/me` the account wins. Signing out removes the accent copy, so
  the next person at the browser sees the brand.
- `usePreferences()` gives `{ preferences, accent, update, saving }`; outside the provider it
  returns the defaults (brand, sidebar).

**Accents** (`ui/theme/accent.ts`, maths in `ui/theme/color.ts`). An accent is derived from one
colour: an 11-step scale at fixed OKLCH lightness with the colour's hue, then per-theme roles
(button fill, hover, label, text, focus ring) corrected for contrast. The fill is moved to the
nearest lightness that reaches 3:1 against every surface it sits on (WCAG 1.4.11) with a white or
near-black label at 4.5:1; text and rings likewise reach 4.5:1 and 3:1, including on tinted tiles.
When the fill differs from the chosen colour in either theme, Personalize says **Adjusted for
readability** and shows the shades used. `applyAccent()` sets `--color-primary-*` and
`--accent-*-light|dark` on `<html>` through the CSSOM (allowed by the CSP); `tokens.css` maps them
onto `--app-action`, `--app-accent`, `--app-ring`, the primary tint and the end of the top-bar
gradient (a dark shade, so white text keeps 4.5:1). The navy start and the secondary colours stay
the brand's.

- Add or change curated palettes in `ACCENT_PALETTES` (an id and a base colour) and their names in
  `preferences.messages.ts`. The id is stored on the account; unknown ids fall back to the brand.
- `accent.test.ts` runs every palette and 250 random colours through the full token contrast matrix
  in both themes; keep it green.

## Home page (dashboard)

`DashboardPage` (`platform/dashboard`) shows:

- a greeting banner ("Good morning/afternoon/evening, {display name}" by the browser's local time),
  the app name, today's date and the enabled modules;
- stat cards from `GET /api/v1/dashboard` (`data.cards[]`: `key`, `label`, `value`, `tone`,
  `description?`, `href?`). The `tone` picks the tint, the `key` picks the icon, and a card with
  `href` is a link. Numbers count up once; the exact value is in screen-reader text. Loading shows
  skeletons, errors show an alert with **Try again**, and an empty list (users without
  administrative cards) shows a "You're all set" panel;
- quick links: a card for every navigation entry the user may open, except Home, with its
  `description`.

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
| `index.tsx` | The `FrontendModule`: `name` equal to the backend module name, `nav`, `routes` and `dashboardIcons` |

```tsx
export const auditModule: FrontendModule = {
  name: 'audit',
  nav: [{ label: AUDIT_TEXT.nav, path: '/admin/audit', icon: ClipboardDocumentListIcon, section: 'admin', minRole: 'ADMIN' }],
  routes: [{ path: 'admin/audit', element: <AuditLogRoute /> }],
  dashboardIcons: { failed_sign_ins_24h: ShieldExclamationIcon },
}
```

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
- `Button` - `<Button variant="primary|secondary|outline|ghost|danger|inverse" size="sm|md|lg" icon={PlusIcon} loading>Save</Button>`; `inverse` is for the brand gradient; keep the text meaningful while loading (e.g. "Saving…").
- `ButtonLink` - a router `Link` styled as a button, for navigation.
- `IconButton` - `<IconButton icon={XMarkIcon} label="Close" />`; `label` is required and also shown as a styled tooltip (`tooltipPlacement`); `loading` swaps the icon for a spinner; `tooltip` (with `aria-disabled`) explains an unavailable action and is announced. Use for compact row actions.
- `IconTile` - `<IconTile icon={UsersIcon} tint="secondary" size="sm|md|lg" solid />`; decorative icon in a tinted rounded tile.
- `BrandMark` - `<BrandMark name={appName} variant="gradient|glass" />`; generated monogram of the app name (no image asset).
- `Card`, `CardHeader`, `CardBody`, `CardFooter` - `<Card><CardHeader title="Details" actions={…} /><CardBody>…</CardBody></Card>`; `interactive` lifts it on hover; `cardClasses()` styles a link as a card.
- `Badge` - `<Badge tone="success" dot>Active</Badge>`; pill in any tint.
- `Alert` - `<Alert tone="danger" role="alert" title="Failed" onDismiss={…}>…</Alert>`; pass `role="alert"` or `role="status"` when it appears after an action.
- `Modal` - `<Modal open onClose title description footer>…</Modal>`; focus trap, Escape and backdrop close.
- `Tabs` - `<Tabs label="Sections" tabs={[{ id, label, content }]} />`; arrow-key navigation.
- `Dropdown` - `<Dropdown trigger="Actions" items={[{ label, onSelect }, { label, to, badge: 'New' }, { separator: true }]} />`; `badge` is a short pill that is part of the item's name.
- `Tooltip` - `<Tooltip content="More"><IconButton … /></Tooltip>`; supplementary text only.
- `Spinner`, `Skeleton` - loading indicators announced as a status.
- `EmptyState` - `<EmptyState icon={InboxIcon} title="No records" action={…} />`.
- `PageHeader` - the page's single `<h1>` with `description`, `actions` and an optional `icon` tile.
- `CopyButton` - `<CopyButton value={requestId} label="Copy request ID" />`; icon button that copies to the clipboard and toasts "Copied" (or the failure).

Formatting (`ui/format.ts`): `relativeTime(iso)` ("3 minutes ago", via `Intl.RelativeTimeFormat`) and
`formatDateTime(iso)` in the user's locale. Use them instead of ad-hoc date code.

Forms (`ui/forms`)
- `Field` - `<Field label="Email" hint="…" error={error} required><Input /></Field>`; wires `for`, `aria-describedby` and `aria-invalid`.
- `Input`, `Textarea`, `Select` (native, `options` prop), `DateInput` (native `type="date"`).
- `SearchInput` - controlled, `onSearch` debounced (300 ms), clear button.
- `Checkbox`, `RadioGroup` (fieldset + legend, optional `error` described on the group), `Switch` (immediate on/off settings).
- `OptionTiles` - native radios drawn as tiles with an icon or a `visual` (e.g. a colour swatch): `<OptionTiles legend="Theme" name="theme" value={v} onChange={set} options={[{ value, label, icon }]} columns={3} />`.
- Existing forms keep `FormError` (`platform/auth/form.view.tsx`) for submit errors and `errorMessage()` for API errors.

Rate limits and errors: `errorMessage()` (`platform/auth/form.ts`) turns any API error into user text.
A 429 becomes "Too many requests. Try again in N seconds." from `Retry-After`; nothing is retried
automatically. `errorCode()` gives the error code for mapping server errors to fields.

Feedback (`ui/feedback`)
- `useToast()` - `toast.success('Saved.')`, `toast.error(…)`, `toast.info(…)`; success and info auto-dismiss after 5 s, errors stay until dismissed.
- `useConfirm()` - `if (await confirm({ title: 'Delete?', tone: 'danger', confirmLabel: 'Delete' })) …`; focus starts on Cancel.
- `ConfirmDialog` - the same dialog, controlled, for confirmations with a pending state.
- `ErrorBoundary` - `<ErrorBoundary fallback={({ reset }) => …} resetKey={key}>`; pages already get one from the shell.
- `SessionExpiryWarning` - `<SessionExpiryWarning open secondsLeft onStayIn onSignOut />`. Presentation only: it is **not wired**, because the backend does not expose session timing yet.

Data display (`ui/data-display`)
- `DataTable` - rounded card with a tinted header row (sticky when `maxHeight` makes the table scroll), zebra and hover rows; typed `columns` (`header`, `cell`, `sortable`, `sortValue`, `rowHeader`, `className`), `rows`, `rowKey`, `caption`, `loading`, `empty`, `actions` (right-aligned). Without `onSortChange` it sorts rows itself; with `sort` + `onSortChange` it leaves order to the server. Sorted headers carry `aria-sort`. With `maxHeight` the table scrolls inside a focusable, named region. `virtualize={{ rowHeight }}` (with `maxHeight`) renders only the rows in view for thousands of rows: rows have that fixed height (keep cells to one line), the table keeps `aria-rowcount`/`aria-rowindex` and announces the row count in its caption, and the virtualizer (`@tanstack/react-virtual`) loads only for such tables. The gallery shows 10,000 rows; no production list needs it yet (they are paged on the server).
- `Pagination` - `<Pagination page totalPages total itemLabel={{ one: 'user', other: 'users' }} maxPage onPageChange />`, matching the API's page envelope.
- `Breadcrumb` - `<Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'Current' }]} />`.

Charts (`ui/charts`)
- `LineChart`, `AreaChart`, `BarChart` (`series`, `categories`) and `DonutChart` (`series`, `labels`), each with a required `title` (accessible name), `height` and optional `options` (typed Chart.js options for that chart type, merged at the top level over the themed defaults).
- Built on Chart.js 4 and `react-chartjs-2` (both MIT). Chart.js loads on first chart render in its own chunk (about 205 kB, 71 kB gzip); a skeleton shows meanwhile. Only the controllers, elements, scales and plugins the wrappers use are registered, in `ChartCanvas.view.tsx`; another chart type must be registered there.
- Colours come from the `--app-chart-1..6` tokens (and text/grid tokens), are re-read when the theme changes, and follow `brand.css`. Animation is off under `prefers-reduced-motion`.
- The canvas is exposed as one image named by `title`; put the key numbers in nearby text or a table when users need exact values.

Error pages (`platform/errors`)
- `ErrorPage` layout (large gradient status numeral with a soft glow and a tinted icon tile) plus `NotFoundPage` (catch-all route, inside the shell), `ForbiddenPage` (`RequireRole`), `ServerErrorPage` (page crashes), `ServiceUnavailablePage` and `SessionExpiredPage` (available; not routed yet).

## Operations pages and banners

- **System health** (`/admin/system`, `platform/system`, SUPER_ADMIN only; nav item in
  Administration with `minRole: 'SUPER_ADMIN'`, route behind `RequireRole`). Four tabs; Headless UI
  unmounts hidden panels, so each tab fetches only when it is opened and has its own Refresh button
  and "Updated hh:mm:ss". Overview: version, uptime, environment, database, the maintenance switch
  (confirmation before turning on; message up to 500 characters), jobs (OK / Failing / Running / Not
  run yet) and the latest backup. Performance: per-route timings, busiest first, p95 ≥ 1 s flagged
  "slow"; numbers reset when the server restarts. Errors: recent server errors with a copyable request
  ID to search the server log. Backups: list, "Back up now" (the server's message, including
  `BACKUP_BUSY` and 429, is toasted and the button stays usable), and the restore steps with a copy
  button and the warning that everyone must sign in again. Lazy-loaded (`app/lazyPages.view.tsx`).
- **Signed-in devices** (`/account/sessions`, `platform/sessions`, every user, from the account
  menu). `describeUserAgent()` turns the User-Agent into "Edge on Windows" style labels ("Unknown
  browser" as fallback). `SessionList`/`SessionRow` are shared with the Users screen's **Sessions**
  dialog (administrator signs a user out everywhere). `CURRENT_SESSION` / `SESSION_NOT_FOUND` answers
  mean the list was stale: an info toast, then the list reloads.
- **Maintenance** (`platform/maintenance`). State starts from `/meta`, switches on when any call
  answers 503 `MAINTENANCE`, and re-reads `/meta` every 30 s while on. Signed-in USERs get the
  full-page `MaintenancePage` (AuthLayout, message, since, Check again, Sign out) and return by
  themselves; ADMIN/SUPER_ADMIN keep working under a `MaintenanceBanner` (links to System health for
  SUPER_ADMIN). The sign-in page shows `MaintenanceSignInNotice`; a refused sign-in shows the
  server's message once. `/set-password` shows the server's message (links are closed to everyone
  during maintenance).
- **Reconnecting banner** (`platform/connection`). A network failure or 502/503/504 that is not
  `MAINTENANCE` shows a non-blocking "Reconnecting…" notice (always-present `role="status"`);
  `/api/v1/health/live` is polled every 5 s and the notice goes when it answers. Failed requests are
  not retried: users repeat their action. The API client exposes this through `onConnectionProblem()`
  and `onMaintenance()`; features do not need to do anything.

## Server data (TanStack Query)

Lists and details load through `@tanstack/react-query`; `platform/api/client.ts` stays the only
HTTP layer (typed calls, CSRF, the single 401 refresh, maintenance and reconnecting signals).

- **Keys** start with the feature: `['users', 'list', { page, search }]`, `['audit', 'events', …]`,
  `['email', 'outbox', …]`, `['dashboard']`, `['sessions', 'mine' | 'user', id]`,
  `['system', 'status' | 'backups']`. Each hook exports its root key for invalidation.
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

`/whats-new` (account menu) renders the app's root `CHANGELOG.md`: only its release sections, with
empty ones (a bare *Unreleased*) and link definitions dropped. The file is read at build time by
the `app-changelog` plugin in `vite.config.ts` as `virtual:app-changelog` (a virtual module rather
than `?raw`, so the dev server never has to serve files outside `frontend/`). The account menu shows
a dot and a **New** item until the user opens the notes for the current `meta.version`; the seen
version is kept per browser (`<short name>:whats-new-seen`). Write entries for users, in Keep a
Changelog sections.

**Markdown** (help and changelog) is rendered by `MarkdownContent` (`platform/content`) on
`react-markdown`: elements, never `innerHTML`; raw HTML is dropped; URLs are sanitised; in-app links
use the router, web links open in a new tab, repository-relative links become plain text. It is
loaded only with those pages.

## Bundles and code splitting

- Lazy routes: Users, System health, Signed-in devices, Help, What's new, module and feature pages
  and the development gallery (`app/lazyPages.view.tsx`, module and feature `*Route.view.tsx`). Home, sign-in and the
  forced password change stay in the main chunk because they are the first screens.
- Vendor chunks (`vite.config.ts`, `codeSplitting.groups`): `react`, `router`, `headlessui`
  (with Floating UI and React Aria) and `tanstack-query`. They change less often than app code, so
  browsers keep them cached across releases. Chart.js, the Markdown renderer and the virtualizer stay
  in the lazy chunks that use them.
- Keep every chunk under Vite's 500 kB warning; check `npm run build` output when adding a library.

## Gallery

Run `npm run dev` and open `/dev/ui` while signed in. It shows every component in a light and a
dark panel, plus overlays, charts and error pages. The route exists only when
`import.meta.env.DEV` is true and is lazy-loaded, so production builds contain neither the route
nor the gallery code.

## Security headers: CSP rules for frontend code

The backend sends this Content-Security-Policy on every response, including the built app:
`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self';
connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`.
Frontend code must work under it:

- **No inline scripts or styles in HTML.** `index.html` holds only the Vite entry `<script src>`
  and stylesheet link. Do not add `<script>…</script>`, `<style>`, `style="…"` attributes or
  `on…=` handlers to it. Work that must run before React (such as applying the theme class) goes in
  `main.tsx`.
- **No `<style>` elements at runtime**, and no libraries that inject them. React `style={{…}}` props
  are fine: they are set through the DOM (CSSOM), which the policy allows. Headless UI, Floating UI
  and Chart.js 4 only use the DOM and are verified under the policy.
- **No `eval`, `new Function` or string `setTimeout`.** Pick libraries that avoid them.
- **Self-host everything.** Fonts (Inter from `@fontsource-variable/inter`), icons (inline SVG from
  `@heroicons/react`) and images ship in the build; no CDNs, web fonts or remote images. Images may
  also be `data:` URIs.
- **Same-origin API only** (`connect-src 'self'`), through `platform/api/client.ts`.
- **Tokens in fragments.** One-time links carry their token in the URL fragment
  (`/set-password#token=…`), which browsers never send to servers. The page reads it once, removes
  it with a history replace and sends it only in a POST body.

The e2e suite (`e2e/tests/fixtures.ts`) fails any test whose page reports a CSP violation, so run
`cd e2e; npx playwright test` after adding a dependency that touches the DOM. Treat a violation as a
frontend bug; do not relax the policy.

## Accessibility rules

- Contrast: text at least 4.5:1, focus rings and control boundaries at least 3:1, in both themes.
  `platform/ui/theme/contrast.test.ts` and `app/brand.test.ts` compute the key pairs (124 per theme),
  including white text on both gradient ends, every tint's text on its tile and soft fill, body
  text on tinted rows, and the hero, table-header and page-wash backgrounds. `color-mix(in srgb …)`
  tokens are resolved in the test, so keep mixes opaque (mix with a surface, not `transparent`). White text on
  the brand light blue fails (about 2:1); use the navy `on-action` text.
- Focus: every focusable element gets a 2 px ring in the `ring` colour (`base.css`); on the brand
  gradient the ring turns white. Dialogs trap
  focus, close on Escape and return focus to their trigger.
- Labels: every control has a visible label (`Field`, `Checkbox`, `Switch`) or, for icon-only
  buttons, a `label`. Charts need a `title`. Tables need a `caption` (may be visually hidden).
- Announcements: toasts use live regions that are always present; errors are assertive.
- Motion: animations and transitions are reduced to near zero under `prefers-reduced-motion`.
- Do not rely on colour alone: the active sidebar entry is also bold and `aria-current="page"`.
