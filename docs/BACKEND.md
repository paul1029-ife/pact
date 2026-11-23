# Metadata and authentication

The application uses PostgreSQL through Prisma 6.19, with a Neon-compatible pooled `DATABASE_URL` and unpooled `DIRECT_URL` for migrations. Set `APP_URL` to the exact deployed origin. Missing configuration returns explicit 503 responses; no memory database or fake success substitutes for persistence.

## Set up

1. Create a Neon database and set the connection strings in `.env` (never commit credentials).
2. Run `npm run db:generate` and `npx prisma migrate deploy`.
3. Configure and deploy the Devnet escrow program using `docs/CONTRACT.md`.
4. Run the application with `APP_URL` matching the browser origin.

## Authentication

`POST /api/wallet/challenge` accepts `{wallet}` and returns `{nonce,message,expiresAt}`. A five-minute random nonce is stored in PostgreSQL and bound to the browser with an HttpOnly, SameSite=Strict cookie. The exact message includes origin, wallet, Devnet, nonce, expiry, and a clear no-payment statement. The wallet signs UTF-8 message bytes.

`POST /api/wallet/verify` accepts `{nonce,signature}` with a base64 Ed25519 signature. Verification checks the exact stored message and wallet. A database transaction atomically consumes the nonce, so concurrent requests cannot replay it. The response sets a 24-hour opaque HttpOnly session cookie; only its SHA-256 hash is stored. Cookies are Secure in production. Mutation routes verify Origin. `GET /api/wallet/session` returns `{wallet}` or `{wallet:null}`. `DELETE` revokes the session. Request bodies are bounded to 64 KiB.

## Agreement APIs

- `POST /api/agreements`: `{address,metadata}`. Authenticated client only. Fetches the actual program account; compares both parties, mint, milestone amounts, and SHA-256 commitment. The metadata is immutable and idempotently saved after initialization. The response is the stored agreement object.
- `GET /api/agreements`: bare array of up to 100 recent metadata records involving the session wallet. These contain committed terms, **not authoritative current balances**. The client reads financial data from Solana.
- `GET /api/agreements/:address`: stored agreement with deliverables, freshly read `chain` state, and `observedAt`; restricted to an on-chain party.
- `POST /api/agreements/:address/reconcile`: same fresh read plus persistence of a timestamped observation. The observation is a cache, not financial authority.
- `POST /api/agreements/:address/deliverables`: `{milestoneIndex,url,note}`. Freelancer only. Requires an exact matching SHA-256 submission commitment already confirmed on-chain. No server fetch of deliverable URLs occurs. HTTPS links only.
- `GET /api/health`: non-secret configuration booleans; this is not a connectivity or deployment test.

`commitmentHash` in `src/lib/validation.ts` hashes recursively key-sorted JSON, retaining array order. The UI validates inputs first, hashes that normalized value, submits the hash on-chain, then saves the same normalized value. All amounts are positive integer base-unit strings. Decimal-to-base-unit conversion uses BigInt, not floating-point arithmetic.

## Recovery and limits

If a transaction succeeds but a metadata write fails, retry with the original draft. The database never decides whether a transfer happened. Details/reconciliation read current on-chain state; chain or database outages return errors rather than stale balances presented as confirmed. Submission retries are idempotent by agreement/index/commitment. No background indexer is required for this MVP; page refresh and explicit reconciliation rebuild observations. Transaction history comes from RPC, not untrusted submitted transaction IDs.

Unit tests cover exact money conversion, malformed dates/URLs, commitment integrity, Ed25519 signature verification, and party authorization. No database credentials were provided, so migration application, concurrent nonce consumption, and authenticated database/RPC integration still require environment-backed testing. Apply infrastructure rate limiting to auth endpoints before a public launch and periodically delete expired sessions. This is a Devnet MVP, not a production security review.

References: [Prisma Neon integration](https://www.prisma.io/docs/orm/v6/overview/databases/neon), [Prisma connection management](https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections), [Next.js cookies](https://nextjs.org/docs/app/api-reference/functions/cookies).
