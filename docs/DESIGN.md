# Pact design system

## Direction

Dark first, a financial tool rather than a marketing toy. The quality bar
comes from Jupiter, Phantom, Tensor, Drift and Backpack: dense but calm data,
monospace numbers, and fast feedback on every transaction. Pact borrows none
of their branding.

The one bold move is the **escrow meter**. The purple→teal gradient only ever
means "money moving from locked to released": progress meters, completed
timeline nodes and connectors, the stepper, and the brand mark. Everything else
is flat near-black. Glass (blur plus translucency) is reserved for layers that
float over content: the top bar, mobile nav, dialogs, toasts and the hero card.

## Tokens

All raw values live in `src/styles/tokens.css`. Components only use `var(--…)`.
`npm run lint:tokens` enforces this; `@media` breakpoints are the one
exception, because CSS can't use custom properties there.

| Group | Tokens |
| --- | --- |
| Primitives | `--p-ink-*` (blue-tinted neutrals), `--p-violet-*`, `--p-teal-*`, `--p-amber-*`, `--p-red-*`, alpha washes |
| Semantic color | `--color-canvas / surface / raised / sunken / glass / scrim`, `--color-line*`, `--color-text*`, `--color-primary*`, `--color-accent*`, `--color-success / warning / danger` (+ `-wash`), `--gradient-accent*` |
| Type | `--font-display` (Bricolage Grotesque), `--font-mono` (DM Mono); `--text-2xs … --text-display` (≈1.25 ratio), leading, tracking, weights, `--measure*` |
| Space | `--space-0 … --space-32` on a 4px base |
| Size | control heights (36/44/52, so touch targets are ≥ 44px), sidebar, topbar, dialog, toast, meter |
| Radius | `--radius-xs … --radius-xl`, `--radius-pill` |
| Effects | `--shadow-sm/md/lg`, `--blur-glass`, `--blur-scrim` |
| Motion | `--duration-fast/base/slow` = 150/200/250 ms, `--ease-out`, `--ease-in-out`. Durations drop to 0 under `prefers-reduced-motion`. |
| Layers | `--z-sticky … --z-toast` |

The light theme (`[data-theme="light"]`) only re-maps semantic tokens.

## Type

- **Bricolage Grotesque** (variable, with an optical-size axis) for display
  text and UI. Large headings pick up its tighter display cut automatically
  (`font-optical-sizing: auto`), and small UI text uses the text cut.
- **DM Mono** for amounts, addresses and transaction hashes (`.amount`,
  `.address`, `.mono`). Units sit
  beside amounts at `--text-unit` in the sans face.

## Components (`src/components`)

| Component | Notes |
| --- | --- |
| `WalletControl` | Connect button that opens the wallet-adapter modal (re-skinned with tokens). Once connected: an address chip that opens an account dialog with SOL and token balances (tickers), copy, Solscan, disconnect. |
| Balance card | `.balance-card` (`.is-featured` adds the soft gradient wash). Values animate with `NumberTicker`. |
| Position row | `.position`: title, role, escrow amount, status badge, segmented milestone meter. |
| `TxStatus` | Three-step stepper (Sign, Send, Confirmed/Failed), a message, and the signature with a Solscan link. |
| Toasts | `useToast()`. Pending and error toasts stay until resolved or dismissed; success toasts auto-dismiss after 6 s. |
| `Skeleton` | Shimmer placeholder for every loading view. |
| `EmptyState` / `ErrorState` | Every data view has empty, error (with retry) and loading states. |
| `Badge` | neutral / success / warning / danger / accent |
| Timeline | Milestone list; the connector turns into the gradient as milestones are paid. |

## Accessibility

- Contrast: body text `--p-ink-50` on `--p-ink-950` is about 18:1, muted text
  `--p-ink-300` about 8:1, subtle text `--p-ink-400` at least 5:1 on every surface, and status
  colors on their washes are at least 8:1. In the light theme every text
  pair is at least 5.2:1. Icons on the gradient use dark ink (≥ 5:1 at both
  ends). Checked with the WCAG 2.1 relative-luminance formula.
- Visible `:focus-visible` rings (`--color-focus`), a skip link, landmarks,
  `aria-pressed` on toggles, `aria-current` on navigation, `role="status"` or
  `role="alert"` on async feedback, and `role="progressbar"` on meters.
- Responsive down to 375px. Below 1024px the sidebar becomes a bottom nav bar
  and the toasts move above it.
