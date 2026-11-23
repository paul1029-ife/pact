# Escrow lifecycle and verification

## Status

Anchor **1.2.2** program, compiled and covered by `anchor test` on a local
validator (see README). It has **not** had an independent audit or a Devnet
deployment recorded in this repo.

## Accounts and seeds

| Account | Seeds | Notes |
| --- | --- | --- |
| Agreement | `["agreement", client, id]` (`id` = 32 random bytes) | Program-owned. Canonical bump stored as `bump`. |
| Vault | `["vault", agreement]` | SPL token account; authority = Agreement PDA. Bump stored as `vault_bump`. |

Agreement fields: `client`, `freelancer`, `mint`, `id`, `commitment` (SHA-256 of
canonical metadata), `total_amount`, `released_amount`, `status`
(`Initialized | Funded | Completed | Refunded`), `refund_requester:
Option<Pubkey>`, and up to 8 `milestones` (`amount`, `submitted`, `released`,
`submission_hash`). Space comes from `InitSpace` and is allocated once.

## Instructions

| Instruction | Who | Allowed when | Effect | Event |
| --- | --- | --- | --- | --- |
| `initialize(id, commitment, amounts)` | client (signer, payer) | — | Creates agreement + vault. 1–8 non-zero amounts, checked total, parties differ, mint has no freeze authority. | `AgreementCreated` |
| `fund()` | recorded client | `Initialized` | Moves `total_amount` from the client's token account to the vault. | `AgreementFunded` |
| `submit(index, hash)` | recorded freelancer | `Funded`, no refund pending | Records an immutable submission hash. | `MilestoneSubmitted` |
| `release(index)` | recorded client | `Funded`, no refund pending, milestone submitted and unpaid | Pays the milestone to a token account **owned by the freelancer**. Last payment sets `Completed`. | `MilestoneReleased` |
| `request_refund()` | either party | `Funded`, none pending | Records consent; pauses submit/release. | `RefundRequested` |
| `withdraw_refund_request()` | the requester only | refund pending | Clears the request. | `RefundRequestWithdrawn` |
| `approve_refund()` | the *other* party | refund pending | Returns `total − released` to a token account **owned by the client**; sets `Refunded`. | `RefundApproved` |
| `close()` | recorded client | `Initialized`, `Completed` or `Refunded` | Sweeps any vault balance to the client, closes the vault and the agreement; rent returns to the client. | `AgreementClosed` |

Every failure maps to a named error in `PactError` (for example `NotClient`,
`WrongDestination`, `CannotApproveOwnRequest`, `NotClosable`). The app shows
each error's message.

## Trust boundaries and limits

The database is not the authority for funds. Every displayed live escrow balance comes from the SPL vault; milestone/payment state comes from the program-owned agreement account. The API checks canonical metadata and submission commitments against current chain data, and observations are timestamped caches only.

Only the client can approve work. Submission does not guarantee payment. The program has no arbitrator or administrator withdrawal instruction. A refund requires both parties. If they disagree, funds may remain locked indefinitely. Already released tokens cannot be reclaimed by this program.

A normal Solana program deployment is **upgradeable** until its upgrade authority is revoked. Whoever retains that authority can replace program logic; that is a trust assumption, not a claim of immutable custody. Review the deployed authority in Explorer. Do not describe a deployment as immutable unless that authority is verifiably revoked. Authority revocation is irreversible and should occur only after validation and explicit release planning.

The mint authority can issue more test tokens. Disabling freeze authority removes its ability to freeze this vault; it does not make the token economically valuable. Unsolicited tokens sent directly to a vault are not assigned to milestones: releases and refunds are bounded by the committed amounts, and any excess is swept to the client on `close`. Rent is reclaimed when the client closes a settled agreement; stray vault tokens are swept to the client at that point. The app refuses to sign outside Devnet, except the explicitly opted-in Node test process used for a local validator.

## Build, test and deploy

See the README.

## Transaction recovery

The client obtains a recent blockhash, asks the wallet to sign and retains the resulting signature before broadcasting. Confirmation errors include that signature. Creation stores an address/metadata journal before signing, records expiry information during the attempt, and blocks duplicate creation after a reload. The recovery reset checks both account existence and signature status/blockhash expiry before clearing an unsuccessful attempt. A confirmed agreement recovers its metadata through the original browser draft. Deliverables also have a separate metadata-retry path after on-chain submission.

Reconciliation is on demand, not a background indexer. RPC failures must surface as errors; never infer settlement from a database row or an optimistic UI state.
