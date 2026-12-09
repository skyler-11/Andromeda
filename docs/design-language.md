# Design language

The agreed visual direction for Andromeda. `frontend-design-system.md` explains how to use the
components; this file says how they should look and why. Apps re-brand through
`frontend/src/app/brand.css` and `brand.ts` and keep these rules.

We take principles from other products, never their assets.

## Idea: a cosmic, disciplined brand

- **Palette:** deep navy for the base, sky blue for action, and comet gold as a rare highlight.
- **The 60-30-10 rule:**
  - **60%:** navy backgrounds;
  - **30%:** surfaces and text;
  - **10%:** sky blue and gold, for buttons, links, the active state and highlights.
- **Gradients and glows are part of the brand,** used in fixed places only (see Gradients). Status
  colours mean status and nothing else.

## Palette

### Dark (the default)
| Role | Value | Notes |
| --- | --- | --- |
| Page background | `#0F1126` | Darkened brand navy; prevents eye strain |
| Surface (cards, sidebar, menus) | `#1B1E45` | Containers and elevated areas |
| Raised (hover, dialogs, popovers) | `#23275A` | |
| Inset (code, logs, inputs) | `#0B0D20` | |
| Hairline | `rgb(142 155 181 / 0.22)` | Dividers and card borders |
| Input border | `rgb(142 155 181 / 0.55)` | Meets the 3:1 non-text contrast rule |
| Primary text | `#F4F7FB` | Cool off-white |
| Muted text | `#8E9BB5` | Timestamps, metadata, help |
| Primary / call to action | `#75C0FF` | Text on it is always navy `#0F1126`, never white |
| Secondary highlight (comet gold) | `#DBBA67` | Rare: active borders, badges, icons, hover. **Never** for body text, labels or headings |

### Light
| Role | Value |
| --- | --- |
| Page background | `#F5F7FC` |
| Surface | `#FFFFFF` |
| Raised | `#FFFFFF` with the floating shadow |
| Inset | `#EEF2F9` |
| Hairline | `#DDE3EF` |
| Input border | `#7C8595` |
| Primary text | `#11132E` |
| Muted text | `#5B6683` |
| Primary button | `#75C0FF` fill with navy text |
| Links and accent text | `#1F6FC2`, because sky blue text fails contrast on white |
| Gold | `#B08D3A` for borders and icons only; `#8A6A1F` if gold must carry meaning as text |

Personalize accents replace the sky blue, and the top bar's gradient ends in a dark shade of the
accent (its navy start stays). The brand palette is the default, and other accents keep the same rules, including navy
text on light fills.

## Gradients and glow (only these places)
| Where | Gradient |
| --- | --- |
| Top bar | Brand default: `#181A42` to `#2B2D80` (55%) to `#2F6FB3`, with white text. With a personal accent: the same navy start and middle, ending in the accent's step 700, darkened where needed so the white text keeps 4.5:1; the same in both themes |
| Sign-in, landing page and Home hero | The surface plus a radial starlight glow `rgb(117 192 255 / 0.15)`; on sign-in and the landing page, a second faint gold glow |
| Primary button | `#75C0FF` to `#4F9FE8` at 135°, navy text; slightly brighter on hover |
| Active tab and active navigation item | A soft accent fill (12–16%) with an accent ring or bar; the accent icon and text |
| Sidebar icon tiles | Tinted tiles, one tint per section, as before |

No other gradients: cards, tables and forms stay flat.

## Typography
| Role | Font | Size and weight |
| --- | --- | --- |
| Hero (sign-in, Home) | Plus Jakarta Sans | 40px / 700 |
| Page title | Plus Jakarta Sans | 24px / 700 |
| Section and card titles | Plus Jakarta Sans | 16–20px / 600–700 |
| Body, forms, tables | Inter | 14px / 400–600, **normal letter spacing** |
| Small, metadata | Inter | 12–13px / 500 |
| Logs, request IDs, code | Geist Mono | 12.5px / 400–500 |

- **Self-hosted:** all three fonts are self-hosted (SIL OFL), and only the weights used are shipped.
- **Figures:** tables, metrics and times use `tabular-nums`.
- **Labels:** eyebrow labels (for example "Good morning") use the muted colour or the accent, never gold.

## Layout and space
- **Full width:** pages use the full width with gutters `px-4 sm:px-6 lg:px-8`, capped at
  **1920px** on very wide screens.
- **Data pages fill it:** tables, dashboards, System Health and logs use full-width tables and
  responsive grids of up to 4–6 columns.
- **Narrow content uses the space too:** forms and articles keep a readable column (about 720px)
  with a help, summary or preview panel beside it on wide screens. They never float alone in the
  middle.
- **Shell:** one 56px gradient top bar, and a full-height sticky sidebar that collapses to an
  icon rail.

## Corner radius
| Token | Value | Use |
| --- | --- | --- |
| `rounded-sm` | 6px | Buttons, inputs, small badges |
| `rounded-md` | 8px | Menus, inner panels, tabs inside the tab container, table frames |
| `rounded-lg` | 12px | Cards, the tab container |
| `rounded-xl` | 16px | Dialogs, the password tips beside sign-in forms |
| `rounded-2xl` | 24px | Heroes, bento tiles |

## Depth
- **Hairlines first.** One soft shadow for floating layers (menus, dialogs, toasts, the sign-in
  card).
- **Frosted glass** only on small floating layers, with a solid fallback under
  `prefers-reduced-transparency` (blur is slow on Citrix/VDI).

## Components
- **Tabs:** pill tabs in a rounded container (surface tint plus hairline, 4px padding). Each
  tab has an icon and a label. The active tab is a filled pill with the accent icon and text,
  with a **sliding indicator** that animates between tabs (reduced motion: no slide).
- **Tab behaviour:** full ARIA tablist behaviour with arrow keys. On narrow screens the tabs
  scroll sideways with fade edges, never a scrollbar.
- **Tables:** hairline-framed, sticky header, Comfortable/Compact density, and row actions that
  fold into "More". Tooltips render in a portal.
- **Forms:** create and edit in centered dialogs.
- **Notices:** a calm inline banner with a status tint, a status hairline and an icon.
- **Empty states:** an icon in a soft tile, a one-line reason and the next action.
- **Density:** a per-user setting in Personalize, Comfortable (default) or Compact. Compact
  tightens rows (44 to 36px), cells, controls (36 to 32px), card padding, sidebar entries and tiles,
  tabs and section gaps; text keeps its size and targets stay at least 24px.

## "What's new": the release timeline
The source is `CHANGELOG.md`, versioned with the code.
- **Release rail:** a sticky rail grouped by year and month with a connecting line. Each release
  shows its version and date, with small coloured dots for the kinds of change it contains, and
  a search that filters releases.
- **Release panel:** the selected release shows its version, date and a "New since your last
  visit" badge. Each section (Added, Changed, Fixed, Security, Removed, Deprecated) has a
  coloured badge, and entries sit on a dot-and-line timeline. Long entries expand.
- **Navigation:** each release has its own address (`/whats-new/1.2.0`) and buttons for older and
  newer releases.
- **Mobile:** the rail becomes a disclosure at the top.

## Motion
Motion explains what changed; it never decorates work screens or slows anyone down. Tokens,
utilities and rules are in `frontend/src/platform/ui/theme/motion.css` (details in
`docs/frontend-design-system.md`, Motion).
- **Timing:** instant 80 ms (a press), fast 150 ms (quick exits), standard 200 ms (state changes),
  enter 300 ms decelerating, exit 200 ms accelerating, slow 400 ms (large surfaces), slower
  600 ms (hero entrances, data reveals). Exits are quicker than entrances.
- **Easing:** standard for state changes, enter (decelerate) for appearing, exit (accelerate) for
  leaving, and a gentle spring only for small floating layers (menus, dialogs, popovers).
- **When to use each category:**
  - *Enter and exit*: pages fade up slightly; menus and dialogs spring in and leave quickly;
    toasts rise from their edge; the drawer slides. Use slides only for panels that come from an
    edge.
  - *Lists*: a list or table staggers only the first time its rows arrive (40 ms a step, at most
    12 steps); paging, sorting and refreshes do not replay it.
  - *Feedback*: once per event and only where it carries meaning (a shake for a wrong password,
    attention for something new); never on a timer.
  - *Loading*: skeletons shimmer, spinners turn; these may repeat while loading lasts.
  - *Data*: numbers count up and bars grow once, when the page opens; live refreshes jump to the
    new value.
  - *Decorative*: only behind hero sections (Home, landing): a slow, faint aurora and float.
    Never on work screens.
- **Performance:** animate transform and opacity only (backgrounds for shimmer and aurora); nothing
  repeats except loaders and hero decorations, and every animation pauses in a hidden tab.
- **Pressed buttons** sink to 98% while held.
- **Reduced motion** (`prefers-reduced-motion`): transitions finish at once, entrances become a
  short fade (150 ms), exits a short fade-out, and feedback, loaders, count-ups, staggers and
  decorations stand still. `prefers-reduced-transparency` is respected as well.
- **Left out on purpose:** glitch, colour-shake, click ripples and glowing rings:
  they do not suit a business app.
## Decisions made while implementing (redesign v1, kept)
- **Input borders** use the stronger values above, for the WCAG 1.4.11 3:1 contrast.
- **Radius names:** Tailwind's radius names are redefined to the scale above.
- **Dark notices:** the status wash is 6% in dark mode.
- **Tables:** row actions fold into "More" when the frame is under 640px or overflows.
- **Sign-in tiles** show from 768px up.

## Decisions made while implementing (design v2)
- **Dark input border:** the 55% hairline measures about 2.6:1 on the surface, so control
  outlines use the opaque `#7A85A4` (3:1 on every dark surface, including the active fill); the
  decorative hairline keeps `rgb(142 155 181 / 0.22)`.
- **Muted text** stays off the 12% accent fill and the 15% glows, where `#8E9BB5` falls just under
  4.5:1 in dark mode; the Home hero uses primary text throughout.
- **Active fill:** 12% in both themes, the low end of the range, so text on it keeps 4.5:1.
- **Top bar:** inside the bar, hover and the active top-navigation item darken (a navy wash) instead
  of lightening, because white text over a light wash falls under 4.5:1 at the sky end; the focus
  ring is white there. The active top-navigation item has a light ring rather than a gold one (gold
  measures 2.8:1 on the sky stop).
- **Gold on light:** `#B08D3A` reaches 3:1 on white but not on the `#F5F7FC` page, so light-mode gold
  marks sit on surfaces (cards, sidebar, menus), not directly on the page.
- **Hero size:** 40px from desktop widths, scaling down to 32px on phones so greetings do not break
  word by word.
- **Inter** ships as its variable file (48 kB), smaller than its four static weights; Plus Jakarta
  Sans (600, 700) and Geist Mono (400, 500) ship as static weights. 800 is not used.
- **Section tints:** Main tiles use the accent tint; Administration tiles use a calm companion of
  the accent (same hue, half the chroma, icon at 3:1), which is the brand secondary tile when no
  personal accent is set. The active entry, in every section, always uses the accent: a solid accent
  tile, accent text and bar. Hovering an entry rings its tile in gold.
- **"New since your last visit"** marks the releases after the version this browser last opened;
  on a first visit only the newest release is marked. The unreleased section is never marked.
- **Release kinds:** Added success, Changed primary, Deprecated warning, Removed neutral, Fixed
  info, Security danger. The rail's unreleased group is "Coming next".
- **Dark for new accounts** needs the backend's preference default to change from `system` to
  `dark`; until then, new accounts follow the operating system once signed in.
- **Accent top bar:** the accent end is corrected until both the white text and the bar's near-white
  muted text (`#EEF2FA`) reach 4.6:1. Measured on the six palettes and on `#FFFF66`, `#F0F0F0`,
  `#FF0000` and `#101010`, white gets at least 5.7:1 on it.
  Very light or very dark accents (yellow, near-white, near-black) give a deep, low-chroma bar.
- **Landing page (optional):** the hero is the Home hero (`hero-glow`) on the sign-in page
  background (`auth-glow`, with the gold glow). Text on the glows is primary text; muted text
  only appears on the tiles and the opaque "What's new" card.
