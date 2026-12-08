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
  menus, dialogs and tooltips scale in (`animate-pop-in`); toasts rise in; interactive cards lift
  on hover; skeletons pulse; stat numbers count up once. All of it is switched off under
  `prefers-reduced-motion` (CSS rule in `base.css`; the count-up checks the media query).
- **Type.** Inter (variable, SIL Open Font License 1.1) is self-hosted from
  `@fontsource-variable/inter`; only the latin file (about 48 kB) is bundled, declared in
  `base.css`. Page titles are bold with tight tracking.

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

- Modes: light, dark and system, chosen from the top-bar theme menu (also on the sign-in page).
- Stored in `localStorage` under `<short name>:theme`. The short name is the optional build-time
  variable `VITE_APP_SHORT_NAME`; without it the key is `andromeda:theme`. The backend's
  `shortName` cannot be used because the theme is applied before `/meta` loads. When storage is
  blocked the choice lasts for the page only.
- System mode follows `prefers-color-scheme` live.
- `main.tsx` sets the `dark` class on `<html>` before React renders (no flash, no inline script,
  so a strict Content-Security-Policy remains possible).
- Tailwind's `dark:` variant works (`.dark` on an ancestor), but components should prefer semantic
  tokens; a `.light` or `.dark` class on any element themes that subtree, which the gallery uses.

## Layout and navigation

The shell (`AppShell`) has a gradient top bar (menu button on small screens, brand mark and app
name, theme menu, account menu with **Change password** and **Sign out**) that gains a shadow
once the page scrolls, and a left sidebar with sections **Main** and **Administration**. Section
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
(`FrontendModule.dashboardIcons: Record<cardKey, Icon>`); unknown keys get a chart icon. The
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
| `<name>.hook.ts` | Loading, error and ready state; filters and paging; actions that refresh the list |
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
features (`src/features/`) use the same pieces through `FEATURE_ROUTES` and `FEATURE_NAV`.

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
- `Dropdown` - `<Dropdown trigger="Actions" items={[{ label, onSelect }, { label, to }, { separator: true }]} />`.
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
- `DataTable` - rounded card with a tinted header row (sticky when `maxHeight` makes the table scroll), zebra and hover rows; typed `columns` (`header`, `cell`, `sortable`, `sortValue`, `rowHeader`, `className`), `rows`, `rowKey`, `caption`, `loading`, `empty`, `actions` (right-aligned). Without `onSortChange` it sorts rows itself; with `sort` + `onSortChange` it leaves order to the server. Sorted headers carry `aria-sort`.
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
