# Changelog

## 0.4.0 — 2026-12-15: Payout Risk (CoinGecko analytics)

Built during the CoinGecko × Superteam Long Tail hackathon, as a new feature
separate from the escrow built in November.

- `/insights`: Payout Risk. A year of CoinGecko daily prices for eight Solana
  payout tokens (USDC, USDT, PYUSD, USDG, SOL, JitoSOL, JUP, BONK), turned into
  funding-to-release outcomes for 7–90 day projects, a dollar calculator,
  stablecoin peg history, Solana DEX liquidity, and a generated, shareable
  headline.
- Wallet exposure check: reads a Solana mainnet wallet's SOL, SPL Token and
  Token-2022 balances (read-only) and values them with the same data.
- `GET /api/insights` (public JSON) and `GET /api/insights/wallet`.
- Server-side CoinGecko client with Demo/Pro/keyless modes, caching and a
  last-good fallback on rate limits; CoinGecko and GeckoTerminal attribution
  next to every data view.
- Pure, unit-tested analysis (`tests/insights.test.ts`, 7 tests).
- Navigation entries and a link from agreement creation.

## 0.3.0 — 2026-11-24: Neon

- **Neon Postgres:** Prisma now uses Neon's pooled `DATABASE_URL` for the app
  and `DATABASE_URL_UNPOOLED` for migrations (replacing `DIRECT_URL`).
  Migrations are applied to the `production` branch.
- **Neon Auth:** optional email accounts through `@neon/auth`, with sign-in and
  sign-up pages, a protected `/account` page (`src/proxy.ts`), and the Better
  Auth proxy at `/api/auth/[...path]`.
- **Breaking:** wallet sign-in routes moved from `/api/auth/{challenge,verify,session}`
  to `/api/wallet/*` to free `/api/auth/*` for Neon Auth.
- New `AccountWallet` table links an account to wallets proven by signature.
  One owner per wallet; linking needs both sessions.
- `scripts/smoke-neon.mjs` (`npm run smoke:neon`) runs end-to-end checks for
  both services.

## 0.2.0 — 2026-11-23

### Security findings in the previous code (ranked)

Found while reviewing the 0.1.0 Anchor program (`programs/pact`) and its client.
Nothing in 0.1.0 had ever been compiled, deployed or run, so none of this was
exploitable in production. All findings are fixed in 0.2.0.

| # | Severity | Finding | Fix |
|---|----------|---------|-----|
| 1 | **Medium** | **Rent and tokens could be locked forever.** There was no close or cancel instruction. An agreement that was initialized but never funded (possible for anyone calling the program directly) and every settled agreement kept ~0.004 SOL of rent locked permanently. Tokens sent straight to a vault were stranded with no way out. | New `close` instruction (client only, never while `Funded`). It sweeps any vault balance to the client, closes the vault through a token CPI, and closes the agreement with `close = client`. |
| 2 | **Medium** | **The program had never been compiled or tested.** The validator suite was skipped by default, so its "attack" tests had never run. | Built and tested with Anchor 1.2.2. `anchor test` runs 14 integration tests on a local validator, with at least one failure case per instruction. |
| 3 | **Low** | **No events.** Indexers and the app had to diff account state to see what happened. | Every state change emits an event (`AgreementCreated`, `AgreementFunded`, `MilestoneSubmitted`, `MilestoneReleased`, `RefundRequested`, `RefundRequestWithdrawn`, `RefundApproved`, `AgreementClosed`). |
| 4 | **Low** | **Vague errors.** One `Unauthorized` code covered wrong signer, wrong destination, self-approval and missing refund request, and `withdraw_refund_request` returned `Unauthorized` for a state problem. | 24 specific error codes: `NotClient`, `NotFreelancer`, `NotParty`, `WrongDestination`, `CannotApproveOwnRequest`, `NoRefundRequest`, `NotRefundRequester`, and more. |
| 5 | **Low** | **Magic-number status and sentinel requester.** `status: u8` (0–3) and `Pubkey::default()` meaning "no refund request" were easy to misread. | `AgreementStatus` enum and `refund_requester: Option<Pubkey>`. |
| 6 | **Low** | **State written after the token transfer.** `release` and `approve_refund` updated state after the CPI. Not exploitable with SPL Token, but the order is fragile. | State is updated before the transfer (checks, then effects, then interactions). |
| 7 | **Info** | **Unneeded `rent` sysvar account** in `initialize`. | Removed. |
| 8 | **Info** | **Freelancer could be the agreement PDA itself**, which turns "release" into a no-op that leaves tokens in the vault. Harmless to anyone but the client, but nonsensical. | `initialize` rejects it (`InvalidFreelancer`). |
| 9 | **Info** | **The client treated a failed preflight as "confirmation uncertain"**, asking users to wait out blockhash expiry for transactions that were never broadcast. | Simulation rejections are now clean failures, shown with the program's error message. Only transport errors are treated as uncertain. |

No issues were found in the server-side wallet authentication: single-use
nonces consumed in a transaction, a same-origin check, httpOnly SameSite=strict
cookies, Ed25519 verification, a 64 KB body cap, and no internal errors leaked
to clients.

**Still not covered:** the program is unaudited, there is no arbiter, and the
upgrade authority is whoever deploys it. See `docs/CONTRACT.md`.

### Smart contract

- Upgraded to **Anchor 1.2.2**, the latest stable release (`otter-sec/anchor`),
  from 0.32.1. CPIs use the 1.x `CpiContext::new(program_id, …)` API.
- Documented PDA seeds as constants (`AGREEMENT_SEED`, `VAULT_SEED`) and in the
  crate docs. Canonical bumps are stored on the agreement and reused.
- Account space comes from `#[derive(InitSpace)]` with `#[max_len(8)]`. It is
  allocated once at init and never reallocated.
- Signer and owner validation goes through typed accounts (`Signer`,
  `Account<Mint>`, `Account<TokenAccount>`, `Program<Token>`), `has_one` with
  custom errors, and `token::mint`/`token::authority` constraints. The single
  `UncheckedAccount` (freelancer pubkey) has a `/// CHECK:` justification.
- All arithmetic is checked (`checked_add`/`checked_sub`, `try_fold`).

### Client and frontend

- **TypeScript client built from the IDL** (`@anchor-lang/core` 1.2.2). It
  replaces the hand-written Borsh encoder and discriminator tables in
  `src/lib/chain.ts`. Run `npm run idl:sync` after `anchor build` to refresh
  `src/lib/idl/`.
- **Typed hooks** (`src/lib/hooks.ts`): `useAgreements`, `useAgreement`, and
  `useWalletBalances`, each with loading, error and stale-response handling.
- **Transaction lifecycle** (`src/components/tx.tsx`): `useTransaction` drives
  signing → sending → confirmed/failed. The inline `TxStatus` stepper and the
  toasts both link to Solscan. Every on-chain action (fund, submit, release,
  request/withdraw/approve refund, close/cancel) goes through it.
- Client-side close and cancel actions for settled and unfunded agreements.

### Design system

- **Design tokens** in `src/styles/tokens.css` cover color primitives, semantic
  colors (dark-first, with a light re-map), the type scale, the 4px spacing
  scale, radii, elevation, blur, motion (150/200/250 ms) and z-index.
  `npm run lint:tokens` fails if a raw color or length appears anywhere else.
- Replaced about 6,000 lines of accreted CSS (more than 600 hardcoded colors,
  plus per-theme override blocks) with one ~2,000-line stylesheet that only
  references tokens.
- Type: Bricolage Grotesque (variable, optical sizing) for display and UI,
  DM Mono for addresses, amounts and transaction hashes.
- The purple→teal gradient is reserved for one job: showing escrow progress
  (meters, completed timeline nodes, the brand mark). Panels are flat
  near-black, with blurred glass only on overlays (top bar, dialogs, toasts,
  the hero card).
- New components: wallet button and account dialog, a re-skinned
  wallet-adapter modal, balance and position cards, a number ticker, skeleton
  loaders, empty and error states for every data view, a transaction stepper,
  and toasts.
- Removed the GSAP entrance animations in favor of a single 250 ms CSS
  entrance. All motion respects `prefers-reduced-motion`.
- Layouts reflow down to 375px, with a bottom navigation bar on mobile. Focus
  rings are visible, and segmented controls and toggles use `aria-pressed`.
