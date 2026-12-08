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
| `frontend/src/platform/ui/gallery/` | Development-only gallery at `/dev/ui`. |

Files follow the repository layering: `*.view.tsx` render, `*.hook.ts` hold state and context,
plain `*.ts` hold helpers and styles. Default component text is in `ui/ui.messages.ts`; error page
text is in `errors/errors.messages.ts`.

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
| `danger-solid`, `{info,success,warning,danger}-soft[-fg/-border]` | Danger button; alerts, badges, toasts |

To re-brand an app, edit `src/app/brand.css`: replace both `primary` and `secondary` scales (all
steps, light to dark). Filled buttons use `primary-400` with `secondary-700` text; links use
`primary-700`; focus rings use `primary-600` (light) and `primary-400` (dark). Semantic variables
(`--app-*`) may also be overridden there in `:root, .light` or `.dark` blocks. Then run `npm test`:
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

The shell (`AppShell`) has a top bar (menu button on small screens, app name, theme menu, account
menu with **Change password** and **Sign out**) and a left sidebar with sections **Main** and
**Administration**. The sidebar collapses to icons on desktop (remembered as
`<short name>:sidebar-collapsed`) and becomes a drawer below the `lg` breakpoint. A skip link
leads to `#main`. Each page renders inside an error boundary: a crash shows the 500 page in the
shell, and navigating away clears it.

Modules and features add entries through their `nav` arrays (`FrontendModule.nav`, `FEATURE_NAV`).
Each entry is `{ label, path, icon?, section?: 'main' | 'admin', minRole?: 'USER' | 'ADMIN' | 'SUPER_ADMIN' }`;
`section` defaults to `'main'` and entries without `minRole` are visible to every signed-in user.
Platform entries (Home; Users for ADMIN and above) use the same mechanism. Hiding an entry and
`RequireRole` (which shows the 403 page) are navigation aids only: the backend enforces access.
Disabled modules contribute nothing.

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
| `index.tsx` | The `FrontendModule`: `name` equal to the backend module name, `nav` and `routes` |

```tsx
export const auditModule: FrontendModule = {
  name: 'audit',
  nav: [{ label: AUDIT_TEXT.nav, path: '/admin/audit', icon: ClipboardDocumentListIcon, section: 'admin', minRole: 'ADMIN' }],
  routes: [{ path: 'admin/audit', element: <AuditLogRoute /> }],
}
```

Register the module in `frontend/src/modules/index.ts` (`MODULE_CATALOG`); it appears only when
`/api/v1/meta` lists it. Test pages with `renderPage()` from `src/test/render.tsx` and the
`stubApi()` helpers; module visibility per role is tested in `src/app/modules.test.tsx`. App
features (`src/features/`) use the same pieces through `FEATURE_ROUTES` and `FEATURE_NAV`.

## Components

Core (`ui/core`)
- `Button` - `<Button variant="primary|secondary|outline|ghost|danger" size="sm|md|lg" icon={PlusIcon} loading>Save</Button>`; keep the text meaningful while loading (e.g. "Saving…").
- `ButtonLink` - a router `Link` styled as a button, for navigation.
- `IconButton` - `<IconButton icon={XMarkIcon} label="Close" />`; `label` is required.
- `Card`, `CardHeader`, `CardBody`, `CardFooter` - `<Card><CardHeader title="Details" actions={…} /><CardBody>…</CardBody></Card>`.
- `Badge` - `<Badge tone="success">Active</Badge>`.
- `Alert` - `<Alert tone="danger" role="alert" title="Failed" onDismiss={…}>…</Alert>`; pass `role="alert"` or `role="status"` when it appears after an action.
- `Modal` - `<Modal open onClose title description footer>…</Modal>`; focus trap, Escape and backdrop close.
- `Tabs` - `<Tabs label="Sections" tabs={[{ id, label, content }]} />`; arrow-key navigation.
- `Dropdown` - `<Dropdown trigger="Actions" items={[{ label, onSelect }, { label, to }, { separator: true }]} />`.
- `Tooltip` - `<Tooltip content="More"><IconButton … /></Tooltip>`; supplementary text only.
- `Spinner`, `Skeleton` - loading indicators announced as a status.
- `EmptyState` - `<EmptyState icon={InboxIcon} title="No records" action={…} />`.
- `PageHeader` - the page's single `<h1>` with `description` and `actions`.

Forms (`ui/forms`)
- `Field` - `<Field label="Email" hint="…" error={error} required><Input /></Field>`; wires `for`, `aria-describedby` and `aria-invalid`.
- `Input`, `Textarea`, `Select` (native, `options` prop), `DateInput` (native `type="date"`).
- `SearchInput` - controlled, `onSearch` debounced (300 ms), clear button.
- `Checkbox`, `RadioGroup` (fieldset + legend), `Switch` (immediate on/off settings).
- Existing forms keep `FormError` (`platform/auth/form.view.tsx`) for submit errors and `errorMessage()` for API errors.

Feedback (`ui/feedback`)
- `useToast()` - `toast.success('Saved.')`, `toast.error(…)`, `toast.info(…)`; success and info auto-dismiss after 5 s, errors stay until dismissed.
- `useConfirm()` - `if (await confirm({ title: 'Delete?', tone: 'danger', confirmLabel: 'Delete' })) …`; focus starts on Cancel.
- `ConfirmDialog` - the same dialog, controlled, for confirmations with a pending state.
- `ErrorBoundary` - `<ErrorBoundary fallback={({ reset }) => …} resetKey={key}>`; pages already get one from the shell.
- `SessionExpiryWarning` - `<SessionExpiryWarning open secondsLeft onStayIn onSignOut />`. Presentation only: it is **not wired**, because the backend does not expose session timing yet.

Data display (`ui/data-display`)
- `DataTable` - typed `columns` (`header`, `cell`, `sortable`, `sortValue`, `rowHeader`), `rows`, `rowKey`, `caption`, `loading`, `empty`, `actions`. Without `onSortChange` it sorts rows itself; with `sort` + `onSortChange` it leaves order to the server. Sorted headers carry `aria-sort`.
- `Pagination` - `<Pagination page totalPages total itemLabel={{ one: 'user', other: 'users' }} maxPage onPageChange />`, matching the API's page envelope.
- `Breadcrumb` - `<Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'Current' }]} />`.

Charts (`ui/charts`)
- `LineChart`, `AreaChart`, `BarChart` (`series`, `categories`) and `DonutChart` (`series`, `labels`), each with a required `title` (accessible name), `height` and optional `options` (typed Chart.js options for that chart type, merged at the top level over the themed defaults).
- Built on Chart.js 4 and `react-chartjs-2` (both MIT). Chart.js loads on first chart render in its own chunk (about 205 kB, 71 kB gzip); a skeleton shows meanwhile. Only the controllers, elements, scales and plugins the wrappers use are registered, in `ChartCanvas.view.tsx`; another chart type must be registered there.
- Colours come from the `--app-chart-1..6` tokens (and text/grid tokens), are re-read when the theme changes, and follow `brand.css`. Animation is off under `prefers-reduced-motion`.
- The canvas is exposed as one image named by `title`; put the key numbers in nearby text or a table when users need exact values.

Error pages (`platform/errors`)
- `ErrorPage` layout plus `NotFoundPage` (catch-all route, inside the shell), `ForbiddenPage` (`RequireRole`), `ServerErrorPage` (page crashes), `ServiceUnavailablePage` and `SessionExpiredPage` (available; not routed yet).

## Gallery

Run `npm run dev` and open `/dev/ui` while signed in. It shows every component in a light and a
dark panel, plus overlays, charts and error pages. The route exists only when
`import.meta.env.DEV` is true and is lazy-loaded, so production builds contain neither the route
nor the gallery code.

## Accessibility rules

- Contrast: text at least 4.5:1, focus rings and control boundaries at least 3:1, in both themes.
  `platform/ui/theme/contrast.test.ts` and `app/brand.test.ts` compute the key pairs. White text on
  the brand light blue fails (about 2:1); use the navy `on-action` text.
- Focus: every focusable element gets a 2 px ring in the `ring` colour (`base.css`). Dialogs trap
  focus, close on Escape and return focus to their trigger.
- Labels: every control has a visible label (`Field`, `Checkbox`, `Switch`) or, for icon-only
  buttons, a `label`. Charts need a `title`. Tables need a `caption` (may be visually hidden).
- Announcements: toasts use live regions that are always present; errors are assertive.
- Motion: animations and transitions are reduced to near zero under `prefers-reduced-motion`.
- Do not rely on colour alone: the active sidebar entry is also bold and `aria-current="page"`.
