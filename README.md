# Pact

**Milestone escrow for freelancers and clients, on Solana.**

A client and a freelancer agree on scope and milestones. The client funds the
full amount once into a program-owned vault, then releases each milestone as
the work is approved. Remaining funds can be refunded only if both sides agree.

> **Devnet only.** The program is unaudited. Never use real funds, mainnet, or
> keys that hold value.

| Layer | Stack |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, Tailwind CSS 4 with design tokens, `@solana/wallet-adapter` (Wallet Standard) |
| Client | `@anchor-lang/core` 1.2.2, typed from the program IDL; `@solana/web3.js` 1.x |
| Program | Anchor **1.2.2** (Rust), classic SPL Token |
| Metadata | PostgreSQL via Prisma (project text and deliverable links only, never funds) |

## Quick start (UI only)

Requires Node.js 22+.

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:3000>. The landing page, `/demo` (sample data, no
wallet) and the agreement form work without any configuration.

| Route | Purpose |
| --- | --- |
| `/` | Product overview with an interactive escrow example |
| `/demo`, `/demo/agreement` | Sample workspace. No transactions. |
| `/dashboard` | Your agreements and balances, read from Solana |
| `/agreements/new` | Create and fund an agreement |
| `/agreements/[address]` | Milestones, submissions, releases, refunds, close |

## Toolchain

| Tool | Version used | Install |
| --- | --- | --- |
| Rust | stable (1.89+) | <https://rustup.rs> |
| Solana / Agave CLI | 4.4.x | `sh -c "$(curl -sSfL https://release.anza.xyz/stable/install)"` |
| Anchor CLI | **1.2.2** | `cargo install --git https://github.com/otter-sec/anchor --tag v1.2.2 anchor-cli --locked` (or `avm install 1.2.2`) |

On Intel Macs the Solana CLI links against Homebrew's `libusb`. If
`brew install libusb` isn't possible, extract the bottle (`brew fetch
--force-bottle libusb`) into `~/.local/lib` and export
`DYLD_FALLBACK_LIBRARY_PATH=$HOME/.local/lib`.

Create a **local development** keypair if you don't have one. Keep it out of
the repo and never put it in `.env`:

```sh
solana-keygen new --no-bip39-passphrase -o ~/.config/solana/id.json
```

## Build and test the program

```sh
anchor build          # compiles the program, writes target/idl + target/types
npm run idl:sync      # copies the IDL and TS types into src/lib/idl/
cargo test -p pact    # Rust unit tests (validation logic, account size)
npm run anchor:test   # = anchor test --validator legacy; starts a local validator, deploys, runs tests/pact.test.ts
```

`anchor test` creates throwaway keypairs and a freeze-less test mint on the
local validator. It covers the happy path of every instruction, plus at least
one rejected case for each: wrong signer, wrong destination, bad amount,
double release, self-approved refund, closing while funded, and so on.

Anchor 1.x defaults to the Surfpool validator. This repo uses Agave's
`solana-test-validator` (`--validator legacy`), with gossip on port 8101
because Docker Desktop commonly holds port 8000 (see `[test.validator]` in
`Anchor.toml`).

The first time you clone with a fresh keypair, run `anchor keys sync` once to
write your program ID into `declare_id!` and `Anchor.toml`, then rebuild.

## Test and build the app

```sh
npm run lint          # ESLint
npm run lint:tokens   # fails on raw colors/lengths outside src/styles/tokens.css
npm run typecheck
npm run test          # backend + IDL client unit tests (no validator)
npm run build
```

## Deploy to Devnet

1. Point the CLI at Devnet and fund the deployer:
   ```sh
   solana config set --url devnet
   solana airdrop 2     # or https://faucet.solana.com
   ```
2. Build and deploy:
   ```sh
   anchor build
   anchor deploy --provider.cluster devnet
   ```
   Note the program ID. In Solscan (Devnet), check that it's executable and
   who holds the **upgrade authority**. Whoever holds it can replace the
   program logic.
3. Create a classic SPL test mint with **no freeze authority**, then mint a
   test balance to the client wallet:
   ```sh
   spl-token create-token --decimals 6          # no --enable-freeze
   spl-token create-account <MINT>
   spl-token mint <MINT> 1000
   ```
4. Copy `.env.example` to `.env` and fill it in:

   | Variable | Meaning |
   | --- | --- |
   | `NEXT_PUBLIC_SOLANA_RPC_URL` | Devnet RPC. Public, so don't embed secret keys. |
   | `NEXT_PUBLIC_ESCROW_PROGRAM_ID` | The program ID from step 2 |
   | `NEXT_PUBLIC_TOKEN_MINT` | The mint from step 3 |
   | `NEXT_PUBLIC_TOKEN_DECIMALS` | The mint's decimals (checked on-chain before funding) |
   | `NEXT_PUBLIC_TOKEN_SYMBOL` | Display label, e.g. `PACT` |
   | `DATABASE_URL` / `DIRECT_URL` | PostgreSQL (pooled / direct) for metadata |
   | `APP_URL` | Exact app origin; required in production |

5. Apply migrations and rebuild (because `NEXT_PUBLIC_*` values are baked in at
   build time):
   ```sh
   npm run db:migrate
   npm run build && npm run start
   ```

The app refuses to sign anything unless the RPC's genesis hash is Devnet's.

## Current Devnet deployment

| | |
| --- | --- |
| Program | [`Bt6vjX3KNPqeAdraBtPvwKUuSRNvTUYD1PUMHBGiTzrF`](https://solscan.io/account/Bt6vjX3KNPqeAdraBtPvwKUuSRNvTUYD1PUMHBGiTzrF?cluster=devnet) (deployed 2026-11-23, slot 525561542) |
| Upgrade authority | `25BprBvJ5fKRhNqapYQFagkidcHz2GgmXe9wtnfJhc2g`, a local dev key. The program is **upgradeable**. |
| IDL | Published on-chain (metadata `HCr3cqPQAU169eNLbXScNWAvsY1T6howigXcw9p9gLYW`) |
| Test token (PACT) | [`HkLRtKD5Y5arfqEQKkKKQqVq724VCskTFH868t5GYKpe`](https://solscan.io/token/HkLRtKD5Y5arfqEQKkKKQqVq724VCskTFH868t5GYKpe?cluster=devnet): 6 decimals, no freeze authority, mint authority is the dev key |

To get test tokens into another wallet:
`spl-token -ud transfer --fund-recipient --allow-unfunded-recipient HkLRtKD5Y5arfqEQKkKKQqVq724VCskTFH868t5GYKpe <AMOUNT> <WALLET>`

## Neon (Postgres + Auth)

`neon.ts` declares the services; `neon deploy` provisions them and writes
`DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (direct), `NEON_AUTH_BASE_URL`
and `NEON_AUTH_JWKS_URL` into `.env.local`.

- **Postgres:** Prisma uses the pooled URL for app queries and the direct URL
  for migrations (`directUrl`). Apply migrations with `npm run db:migrate`,
  which reads `.env.local`.
- **Neon Auth** (Managed Better Auth) adds optional email accounts:
  `/auth/sign-in`, `/auth/sign-up`, and `/account` (protected by `src/proxy.ts`).
  Better Auth's endpoints are proxied at `/api/auth/[...path]`. Pact's wallet
  sign-in lives at `/api/wallet/*` and remains the only authority for
  agreements and funds. An account links to wallets through
  `POST /api/account/wallets`, which needs both an account session and a
  signed wallet session for that wallet.
- Add `NEON_AUTH_COOKIE_SECRET` yourself (`openssl rand -base64 32`).
- Trust each app origin in Neon Auth. `localhost` is allowed by default, but
  `127.0.0.1` isn't: `npx neon@latest neon-auth domain add http://127.0.0.1:3000`.
  Add your production origin the same way.
- Shared SMTP works for development only; set custom SMTP before production.
- `npm run smoke:neon` runs 25 end-to-end checks against a running server
  (`npm run build && npm run start`).

## Two-wallet walkthrough (Devnet)

1. **Client:** open `/agreements/new`, connect, enter the freelancer's wallet
   and two milestones, review, and sign. Initialize and fund happen in one
   atomic transaction.
2. **Freelancer** (separate browser profile): open the agreement, sign in to
   view details, then choose **Submit work** with an `https://` link. This
   records a hash on-chain. It doesn't pay anyone.
3. **Client:** choose **Review and release**. The transaction stepper shows
   Sign, Send, then Confirmed, with a Solscan link. The milestone can't be
   paid twice.
4. Optional: either party requests a refund and the other approves it. The
   remaining escrow returns to the client.
5. Once the agreement is settled, the client can **Close** it to reclaim the
   rent. Any stray vault tokens go back to the client.

## Project layout

```
programs/pact/src/lib.rs   Anchor program (instructions, accounts, events, errors)
tests/pact.test.ts         anchor test suite (local validator)
tests/chain.test.ts        IDL client unit tests
src/lib/chain.ts           IDL-typed client: PDAs, decoding, instruction builders, send
src/lib/hooks.ts           useAgreements / useAgreement / useWalletBalances
src/lib/idl/               generated IDL + types (npm run idl:sync)
src/components/tx.tsx      useTransaction, <TxStatus>, toasts
src/components/ui.tsx      Badge, Amount, NumberTicker, Skeleton, Empty/Error states
src/styles/tokens.css      design tokens: the only place raw values live
src/app/globals.css        component styles (token references only)
```

See [CHANGELOG.md](CHANGELOG.md) for what changed and the security review,
[docs/CONTRACT.md](docs/CONTRACT.md) for trust assumptions, and
[docs/DESIGN.md](docs/DESIGN.md) for the design system.
