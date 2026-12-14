# Design

Secure Ledger's interface is a **green-bar continuous-form ledger sheet**: the paper accountants printed ledgers on. The history table is the product, so it is drawn as that sheet rather than wrapped in dashboard cards. Mode: Operate. Tokens live in `frontend/src/style.css`.

## Color

Restrained: neutrals and paper bands, one accent. Light and dark follow `prefers-color-scheme`. Every value is an OKLCH custom property exposed to Tailwind through `@theme inline`.

| Token | Role | Light | Dark |
| --- | --- | --- | --- |
| `desk` | page ground behind the sheet | `oklch(0.955 0.008 165)` | `oklch(0.17 0.012 250)` |
| `paper` | the sheet, header, drawer | `oklch(0.995 0.003 160)` | `oklch(0.205 0.014 250)` |
| `band` | green-bar band, hover fills | `oklch(0.958 0.026 158)` | `oklch(0.245 0.03 165)` |
| `band-strong` | row hover, landed-entry flash, selection | `oklch(0.915 0.05 158)` | `oklch(0.31 0.055 160)` |
| `rule` | hairlines, input borders | `oklch(0.87 0.028 160)` | `oklch(0.32 0.025 200)` |
| `perforation` | dashed tear lines, tractor holes | `oklch(0.8 0.03 160)` | `oklch(0.38 0.03 180)` |
| `ink` | text and figures | `oklch(0.27 0.05 258)` | `oklch(0.94 0.01 160)` |
| `ink-muted` | secondary text, IBANs, labels | `oklch(0.47 0.035 252)` | `oklch(0.74 0.02 180)` |
| `ledger` | **the only accent**: primary action, focus, current page, sort arrow | `oklch(0.45 0.1 158)` | `oklch(0.76 0.13 158)` |
| `vermilion` | errors only | `oklch(0.53 0.19 32)` | `oklch(0.72 0.16 32)` |

Rule: the accent never decorates. If something is green, it is either the action you can take or the state you are in.

## Type

- **Geist Variable** (self-hosted via Fontsource) for all UI text. Fixed rem scale: page title 26-28px semibold at -0.025em, body 14-15px, labels 13px.
- **Geist Mono Variable** with `tabular-nums slashed-zero` (`.figures`) for data only: amounts, IBANs, currency codes, times, counts. Money lines up digit for digit. Dates use the sans face with tabular numerals.
- Amounts are right-aligned, `font-medium`, formatted from the exact decimal string with `Intl.NumberFormat`. Decimal places always match the currency.

## Material and layout

- **Bands:** rows are banded in pairs (`floor(i / 2) % 2`), the green-bar rhythm. On phones the same bands carry the slip layout.
- **Tractor feed:** punched margins (`.tractor-feed`, radial-gradient holes on a 24px pitch) edge the sheet at `xl` widths and the sign-in paper panel. They only appear where there is room, never on phones.
- **Perforation:** a 2px dashed `perforation` rule marks tear lines: above the pager and the drawer actions, and in the sign-in footnote.
- **Elevation:** one shadow token (`shadow-sheet`) for the sheet, drawer and toasts. No border-plus-shadow ghost cards.
- **Radius:** 6px (`rounded-md`) for controls, 8px (`rounded-lg`) for the sheet and toasts. Nothing is pill-shaped.
- **Width:** content max 1400px. Gutters 16 / 24 / 40px.

## Components

- `btn-primary` (ledger fill), `btn-quiet` (paper with hairline), plain ghost `btn` for toolbar actions. All press down 1px on `:active`, and disabled is 50% opacity.
- `field-input`: label above, error below in vermilion with `aria-invalid`, focus ring in the accent (vermilion when invalid).
- Sortable column headers show a neutral double arrow at rest and an accent arrow when active. They set `aria-sort`.
- The new-transaction drawer is a native `<dialog>` pinned right, full-height, max 30rem, and full width on phones.
- Toasts appear bottom-right, at most four at a time. Errors use `role="alert"`.

## Motion

State only, 150-250ms, `cubic-bezier(0.16, 1, 0.3, 1)`, and all of it is off under `prefers-reduced-motion`.

- **Signature:** a newly recorded entry lands at the top of the sheet in `band-strong` and fades to its band over 1.8s.
- Page, sort and filter changes "feed" the sheet: a 6px rise and fade-in over 200ms. While the next page loads, the current one dims to 60%.
- The drawer slides 24px in from the right.
