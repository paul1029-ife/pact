"use client";
import { useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  Archive,
  Check,
  ChevronLeft,
  ExternalLink,
  FileSearch,
  FileText,
  LockKeyhole,
  RefreshCw,
  Undo2,
  X,
  XCircle,
} from "lucide-react";
import { WalletControl } from "./wallet-provider";
import {
  Amount,
  Badge,
  ButtonLink,
  EmptyState,
  ErrorState,
  NumberTicker,
  Skeleton,
  solscanAccount,
  solscanTx,
} from "./ui";
import { TxStatus, useToast, useTransaction } from "./tx";
import { EscrowValue } from "./insights/escrow-value";
import {
  approveRefund,
  cancelAgreement,
  closeAgreement,
  releaseMilestone,
  requestRefund,
  submitMilestone,
  withdrawRefundRequest,
} from "@/lib/chain";
import { useAgreement } from "@/lib/hooks";
import {
  api,
  authenticate,
  formatTokens,
  messageOf,
  reconcile,
  saveDeliverable,
  saveMetadata,
  shortAddress,
  type StoredAgreement,
} from "@/lib/api-client";
import {
  commitmentHash,
  createMetadataSchema,
  deliverableSchema,
} from "@/lib/validation";
import { agreementLabel, agreementTone } from "@/lib/status";

type Action =
  | { kind: "release" | "submit"; index: number }
  | {
      kind: "refund" | "approve-refund" | "withdraw-refund" | "close" | "cancel";
    };

const COPY: Record<
  Action["kind"],
  { title: string; body: string; cta: string; label: string; success: string }
> = {
  submit: {
    title: "Submit this milestone",
    body: "Share a link and a short note. The submission is recorded on Solana and can’t be replaced. Your client still has to approve payment.",
    cta: "Submit for review",
    label: "Submission",
    success: "Work submitted",
  },
  release: {
    title: "Release this payment",
    body: "Funds go straight to the freelancer. Check the deliverable first: once this confirms, the payment can’t be reversed.",
    cta: "Approve and release",
    label: "Release",
    success: "Payment released",
  },
  refund: {
    title: "Request a mutual refund",
    body: "Records your consent to return the remaining escrow to the client. The other party has to approve. Submissions and releases pause until then. No tokens move yet.",
    cta: "Request refund",
    label: "Refund request",
    success: "Refund requested",
  },
  "withdraw-refund": {
    title: "Withdraw your refund request",
    body: "Clears your request so submissions and releases can continue. No tokens move.",
    cta: "Withdraw request",
    label: "Withdrawal",
    success: "Refund request withdrawn",
  },
  "approve-refund": {
    title: "Approve the refund",
    body: "Returns everything still in escrow to the client and ends the agreement. Payments already released stay with the freelancer.",
    cta: "Approve refund",
    label: "Refund",
    success: "Refund complete",
  },
  close: {
    title: "Close this agreement",
    body: "Archives the settled agreement on-chain: any stray tokens in the vault go to the client and the account rent (SOL) is returned to you. The transaction history stays on Solana.",
    cta: "Close and reclaim rent",
    label: "Close",
    success: "Agreement closed",
  },
  cancel: {
    title: "Cancel this unfunded agreement",
    body: "This agreement was never funded. Cancelling deletes it and returns the account rent to you.",
    cta: "Cancel agreement",
    label: "Cancellation",
    success: "Agreement cancelled",
  },
};

export function AgreementDetail({ address }: { address: string }) {
  const { publicKey } = useWallet();
  return (
    <Detail
      key={`${address}:${publicKey?.toBase58() ?? "none"}`}
      address={address}
    />
  );
}

function Detail({ address }: { address: string }) {
  const wallet = useWallet();
  const toast = useToast();
  const query = useAgreement(address);
  const tx = useTransaction();
  const [stored, setStored] = useState<StoredAgreement | null>(null);
  const [metaBusy, setMetaBusy] = useState(false);
  const [metaError, setMetaError] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");
  const [closed, setClosed] = useState(false);
  const symbol = process.env.NEXT_PUBLIC_TOKEN_SYMBOL || "TOKEN";
  const me = wallet.publicKey?.toBase58();

  if (closed)
    return (
      <section className="card">
        <EmptyState
          icon={<Archive size={22} />}
          title="Agreement closed"
          actions={<ButtonLink href="/dashboard">Back to agreements</ButtonLink>}
        >
          <p>
            The account was closed and its rent returned. Its full history is
            still on{" "}
            <a className="link" href={solscanAccount(address)} target="_blank" rel="noopener noreferrer">
              Solscan
            </a>
            .
          </p>
        </EmptyState>
      </section>
    );

  if (query.loading && !query.data) return <DetailSkeleton />;
  if (!query.data)
    return (
      <>
        <BackLink />
        <section className="card">
          <ErrorState
            title="This agreement isn’t available"
            message={
              query.error ??
              "It may still be confirming. Check the address and try again."
            }
            onRetry={() => void query.refresh()}
          />
        </section>
      </>
    );

  const { agreement: a, history } = query.data;
  const isClient = a.client === me;
  const isFreelancer = a.freelancer === me;
  const isParty = isClient || isFreelancer;
  const fmt = (v: bigint) => formatTokens(v, a.mintDecimals);
  const paid = a.milestones.filter((m) => m.released).length;
  const progress = a.totalAmount
    ? Number((a.releasedAmount * 10000n) / a.totalAmount) / 100
    : 0;
  const recoveryKey = `pact:recovery:${address}`;
  const hasRecovery =
    typeof window !== "undefined" && !!localStorage.getItem(recoveryKey);

  const signer = () => {
    if (!wallet.publicKey || !wallet.signTransaction)
      throw new Error("Connect a wallet that can sign transactions.");
    return { publicKey: wallet.publicKey, signTransaction: wallet.signTransaction };
  };

  async function withMeta<T>(fn: () => Promise<T>) {
    setMetaBusy(true);
    setMetaError("");
    try {
      return await fn();
    } catch (e) {
      setMetaError(messageOf(e));
    } finally {
      setMetaBusy(false);
    }
  }
  const loadMetadata = () =>
    withMeta(async () => {
      await authenticate(wallet);
      setStored(await api<StoredAgreement>(`/api/agreements/${address}`));
    });
  const recoverMetadata = () =>
    withMeta(async () => {
      const raw = localStorage.getItem(recoveryKey);
      if (!raw) throw new Error("No recovery data in this browser.");
      const recovery = createMetadataSchema.parse(JSON.parse(raw));
      if (recovery.address !== address)
        throw new Error("Recovery data belongs to a different agreement.");
      await authenticate(wallet);
      await saveMetadata(address, recovery.metadata);
      localStorage.removeItem(recoveryKey);
      if (me) localStorage.removeItem(`pact:funding:${me}`);
      setStored(await api<StoredAgreement>(`/api/agreements/${address}`));
      toast.push({ tone: "success", title: "Agreement details restored" });
    });
  const recoverDeliverable = (index: number) =>
    withMeta(async () => {
      const raw = localStorage.getItem(`pact:deliverable:${address}:${index}`);
      if (!raw) throw new Error("No unsaved deliverable in this browser.");
      const input = deliverableSchema.parse(JSON.parse(raw));
      await authenticate(wallet);
      await saveDeliverable(address, input);
      localStorage.removeItem(`pact:deliverable:${address}:${index}`);
      setStored(await api<StoredAgreement>(`/api/agreements/${address}`));
      toast.push({ tone: "success", title: "Deliverable details saved" });
    });

  function open(next: Action) {
    tx.reset();
    setFormError("");
    if (next.kind === "submit") {
      setUrl("");
      setNote("");
    }
    setAction(next);
  }

  async function perform() {
    if (!action) return;
    setFormError("");
    const copy = COPY[action.kind];
    let deliverable: ReturnType<typeof deliverableSchema.parse> | null = null;
    let hash = "";
    if (action.kind === "submit") {
      try {
        deliverable = deliverableSchema.parse({
          milestoneIndex: action.index,
          url,
          note,
        });
        // Sign in before the on-chain step so the deliverable can be saved after.
        await authenticate(wallet);
        hash = await commitmentHash(deliverable);
        localStorage.setItem(
          `pact:deliverable:${address}:${action.index}`,
          JSON.stringify(deliverable),
        );
      } catch (e) {
        setFormError(
          /url/i.test(messageOf(e))
            ? "Enter a valid https:// link and a short note."
            : messageOf(e),
        );
        return;
      }
    }
    const signature = await tx.run(
      copy.label,
      (onProgress) => {
        const s = signer();
        switch (action.kind) {
          case "submit":
            return submitMilestone(s, address, action.index, hash, onProgress);
          case "release":
            return releaseMilestone(s, address, action.index, onProgress);
          case "refund":
            return requestRefund(s, address, onProgress);
          case "withdraw-refund":
            return withdrawRefundRequest(s, address, onProgress);
          case "approve-refund":
            return approveRefund(s, address, onProgress);
          case "close":
            return closeAgreement(s, address, onProgress);
          case "cancel":
            return cancelAgreement(s, address, onProgress);
        }
      },
      { success: copy.success },
    );
    if (!signature) {
      await query.refresh();
      return;
    }
    if (action.kind === "close" || action.kind === "cancel") {
      setClosed(true);
      return;
    }
    if (deliverable) {
      try {
        await saveDeliverable(address, deliverable);
        localStorage.removeItem(`pact:deliverable:${address}:${deliverable.milestoneIndex}`);
        setStored(await api<StoredAgreement>(`/api/agreements/${address}`));
      } catch {
        toast.push({
          tone: "error",
          title: "Deliverable link not saved",
          description:
            "The on-chain submission succeeded. Use “Restore submission details” to retry.",
        });
      }
    }
    await query.refresh();
    if (stored) await reconcile(address).catch(() => undefined);
  }

  const selected = action && "index" in action ? a.milestones[action.index] : null;
  const dialogAmount =
    action?.kind === "release" && selected
      ? selected.amount
      : action?.kind === "approve-refund"
        ? a.totalAmount - a.releasedAmount
        : null;
  const settled = a.status === "completed" || a.status === "refunded";

  return (
    <>
      <BackLink />
      <div className="page-head">
        <div>
          <Badge tone={agreementTone(a)}>{agreementLabel(a)}</Badge>
          <h1>{stored?.metadata.title || "Agreement"}</h1>
          <p className="mono small">{address}</p>
        </div>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => void query.refresh()}
          disabled={query.loading || tx.busy}
        >
          <RefreshCw size={15} className={query.loading ? "spin" : ""} />
          Refresh
        </button>
      </div>

      {query.error && (
        <div className="callout callout-danger" role="alert">
          <XCircle size={18} />
          <div>
            <strong>Couldn’t refresh from Solana</strong>
            {query.error} The values below may be out of date.
          </div>
        </div>
      )}
      {a.refundRequester && a.status === "funded" && (
        <div className="callout callout-warning" role="status">
          <Undo2 size={18} />
          <div>
            <strong>Refund pending</strong>
            {a.refundRequester === me
              ? "You asked for a refund. It completes when the other party approves, or you can withdraw it."
              : "The other party asked for a refund. Submissions and releases are paused until you approve or they withdraw."}
          </div>
        </div>
      )}

      <div className="balance-grid">
        <div className="balance-card is-featured">
          <span className="balance-label">
            <LockKeyhole size={15} /> Held in escrow
          </span>
          <Amount
            className="balance-value"
            value={<NumberTicker value={fmt(a.vaultBalance)} />}
            unit={symbol}
          />
          <div className="meter" role="progressbar" aria-label="Released to freelancer" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <span className="meter-fill" style={{ "--progress": `${progress}%` } as React.CSSProperties} />
          </div>
          <span className="balance-note">
            {paid} of {a.milestones.length} milestones paid
          </span>
        </div>
        <div className="balance-card">
          <span className="balance-label">Total agreed</span>
          <Amount className="balance-value" value={fmt(a.totalAmount)} unit={symbol} />
        </div>
        <div className="balance-card">
          <span className="balance-label">Released</span>
          <Amount
            className="balance-value"
            value={<NumberTicker value={fmt(a.releasedAmount)} />}
            unit={symbol}
          />
        </div>
      </div>

      <div className="split">
        <div className="stack-lg">
          <section className="card" aria-labelledby="scope-heading">
            <div className="card-header">
              <h2 id="scope-heading" className="card-title">
                Scope
              </h2>
              <FileText size={18} className="subtle" aria-hidden="true" />
            </div>
            {stored ? (
              <p className="measure">{stored.metadata.description}</p>
            ) : (
              <div className="stack">
                <p className="muted small">
                  Project details and deliverable links are private to the
                  client and freelancer. Balances are public and shown above.
                </p>
                <div className="cluster">
                  {!wallet.connected ? (
                    <WalletControl />
                  ) : isParty ? (
                    <button
                      className="btn btn-secondary"
                      onClick={() => void loadMetadata()}
                      disabled={metaBusy}
                    >
                      {metaBusy ? "Waiting for signature…" : "Sign in to view details"}
                    </button>
                  ) : (
                    <p className="muted small">
                      Connect the client or freelancer wallet to see details.
                    </p>
                  )}
                </div>
                {hasRecovery && isClient && (
                  <div className="callout">
                    <FileSearch size={18} />
                    <div>
                      <strong>Unsaved details found in this browser</strong>
                      The agreement was funded but its details weren’t saved.
                      <div className="cluster">
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => void recoverMetadata()}
                          disabled={metaBusy}
                        >
                          Restore details
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            {metaError && (
              <p role="alert" className="callout callout-danger mt-4">
                {metaError}
              </p>
            )}
          </section>

          <section className="card" aria-labelledby="milestones-heading">
            <div className="card-header">
              <h2 id="milestones-heading" className="card-title">
                Milestones
              </h2>
              <span className="muted small">
                {paid} of {a.milestones.length} paid
              </span>
            </div>
            <ol className="timeline">
              {a.milestones.map((m, i) => {
                const meta = stored?.metadata.milestones[i];
                const deliverable = stored?.deliverables.findLast(
                  (d) => d.milestoneIndex === i,
                );
                const active =
                  !m.released && a.status === "funded" && !a.refundRequester;
                return (
                  <li
                    key={i}
                    className={`timeline-item ${m.released ? "is-done" : m.submitted ? "is-review" : ""}`}
                  >
                    <span className="node" aria-hidden="true">
                      {m.released ? <Check size={14} /> : i + 1}
                    </span>
                    <div className="timeline-body">
                      <div className="timeline-head">
                        <h3>{meta?.title || `Milestone ${i + 1}`}</h3>
                        <Amount value={fmt(m.amount)} unit={symbol} />
                      </div>
                      <div className="cluster">
                        <Badge
                          tone={m.released ? "success" : m.submitted ? "warning" : "neutral"}
                        >
                          {m.released
                            ? "Paid"
                            : m.submitted
                              ? "Awaiting approval"
                              : "Not submitted"}
                        </Badge>
                        {meta?.deadline && (
                          <span className="tiny muted">
                            Target{" "}
                            {new Date(`${meta.deadline}T12:00:00`).toLocaleDateString(
                              "en-GB",
                              { day: "numeric", month: "short", year: "numeric" },
                            )}
                          </span>
                        )}
                      </div>
                      {meta?.description && <p>{meta.description}</p>}
                      {deliverable && (
                        <div className="deliverable">
                          <p>{deliverable.note}</p>
                          <a
                            className="link"
                            href={deliverable.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open deliverable <ExternalLink size={12} />
                          </a>
                        </div>
                      )}
                      {active && (
                        <div className="timeline-actions">
                          {isFreelancer && !m.submitted && (
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => open({ kind: "submit", index: i })}
                              disabled={tx.busy}
                            >
                              Submit work
                            </button>
                          )}
                          {isFreelancer && m.submitted && !deliverable && stored && (
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => void recoverDeliverable(i)}
                              disabled={metaBusy}
                            >
                              Restore submission details
                            </button>
                          )}
                          {isClient && m.submitted && (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => open({ kind: "release", index: i })}
                              disabled={tx.busy}
                            >
                              Review and release
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="card" aria-labelledby="activity-heading">
            <div className="card-header">
              <h2 id="activity-heading" className="card-title">
                On-chain activity
              </h2>
            </div>
            {history.length ? (
              <ul className="activity">
                {history.map((h) => (
                  <li key={h.signature}>
                    <span className={`activity-icon ${h.err ? "is-failed" : ""}`}>
                      {h.err ? <X size={14} /> : <Check size={14} />}
                    </span>
                    <div>
                      <a
                        className="link"
                        href={solscanTx(h.signature)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span className="mono">{shortAddress(h.signature)}</span>
                        <ExternalLink size={12} />
                      </a>
                      <small>
                        {h.err ? "Failed" : "Confirmed"}
                        {h.blockTime
                          ? `, ${new Date(h.blockTime * 1000).toLocaleString("en-GB")}`
                          : ""}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">This RPC returned no recent transactions.</p>
            )}
          </section>
        </div>

        <aside className="split-aside">
          <EscrowValue
            address={address}
            mint={a.mint}
            decimals={a.mintDecimals}
            totalAmount={a.totalAmount}
            vaultBalance={a.vaultBalance}
          />
          <section className="card" aria-labelledby="parties-heading">
            <h2 id="parties-heading" className="card-title">
              Parties
            </h2>
            <div className="party">
              <span className="avatar is-accent">C</span>
              <div>
                <small>Client{isClient ? " (you)" : ""}</small>
                <span className="address">{a.client}</span>
              </div>
            </div>
            <div className="party">
              <span className="avatar is-teal">F</span>
              <div>
                <small>Freelancer{isFreelancer ? " (you)" : ""}</small>
                <span className="address">{a.freelancer}</span>
              </div>
            </div>
            <hr className="divider" />
            <dl className="kv">
              <div>
                <dt>Network</dt>
                <dd>Solana Devnet</dd>
              </div>
              <div>
                <dt>Token mint</dt>
                <dd className="mono">{shortAddress(a.mint)}</dd>
              </div>
              <div>
                <dt>Escrow account</dt>
                <dd>
                  <a className="link" href={solscanAccount(address)} target="_blank" rel="noopener noreferrer">
                    Solscan <ExternalLink size={12} />
                  </a>
                </dd>
              </div>
            </dl>
          </section>

          {isParty && a.status === "funded" && (
            <section className="card" aria-labelledby="refund-heading">
              <h2 id="refund-heading" className="card-title">
                End early
              </h2>
              <p className="card-sub">
                Remaining funds return to the client only if both of you agree.
                Released payments can’t be reversed, and there’s no arbiter.
              </p>
              <div className="cluster mt-4">
                {!a.refundRequester ? (
                  <button className="btn btn-secondary btn-sm" onClick={() => open({ kind: "refund" })} disabled={tx.busy}>
                    Request refund
                  </button>
                ) : a.refundRequester === me ? (
                  <button className="btn btn-secondary btn-sm" onClick={() => open({ kind: "withdraw-refund" })} disabled={tx.busy}>
                    Withdraw request
                  </button>
                ) : (
                  <button className="btn btn-danger btn-sm" onClick={() => open({ kind: "approve-refund" })} disabled={tx.busy}>
                    Approve refund
                  </button>
                )}
              </div>
            </section>
          )}

          {isClient && (settled || a.status === "initialized") && (
            <section className="card" aria-labelledby="close-heading">
              <h2 id="close-heading" className="card-title">
                {settled ? "Archive" : "Unfunded"}
              </h2>
              <p className="card-sub">
                {settled
                  ? "This agreement is settled. Close it to reclaim the account rent."
                  : "This agreement was created but never funded."}
              </p>
              <div className="cluster mt-4">
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => open({ kind: settled ? "close" : "cancel" })}
                  disabled={tx.busy}
                >
                  <Archive size={14} />
                  {settled ? "Close agreement" : "Cancel agreement"}
                </button>
              </div>
            </section>
          )}
        </aside>
      </div>

      <Dialog.Root
        open={!!action}
        onOpenChange={(o) => {
          if (!o && !tx.busy) setAction(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="dialog">
            {action && (
              <>
                <Dialog.Title className="dialog-title">
                  {COPY[action.kind].title}
                </Dialog.Title>
                <Dialog.Description className="dialog-description">
                  {COPY[action.kind].body}
                </Dialog.Description>
                {action.kind === "release" && (
                  <p className="small">
                    Recipient{" "}
                    <span className="mono">{shortAddress(a.freelancer)}</span>
                  </p>
                )}
                {action.kind === "submit" && tx.state.phase === "idle" && (
                  <>
                    <label className="field">
                      <span className="field-label">Deliverable link</span>
                      <input
                        className="input"
                        type="url"
                        inputMode="url"
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        placeholder="https://"
                        required
                        aria-invalid={!!formError}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Note for your client</span>
                      <textarea
                        className="textarea"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        rows={3}
                        placeholder="What’s ready to review?"
                        required
                      />
                    </label>
                  </>
                )}
                {dialogAmount !== null && (
                  <div className="dialog-amount">
                    <Amount value={fmt(dialogAmount)} unit={symbol} />
                  </div>
                )}
                {formError && (
                  <p role="alert" className="callout callout-danger">
                    {formError}
                  </p>
                )}
                <TxStatus state={tx.state} />
                <div className="dialog-actions">
                  {tx.state.phase === "confirmed" ? (
                    <Dialog.Close className="btn btn-primary">Done</Dialog.Close>
                  ) : (
                    <>
                      <Dialog.Close className="btn btn-ghost" disabled={tx.busy}>
                        Cancel
                      </Dialog.Close>
                      <button
                        className={`btn ${action.kind === "approve-refund" ? "btn-danger" : "btn-primary"}`}
                        onClick={() => void perform()}
                        disabled={tx.busy}
                      >
                        {tx.busy
                          ? "Waiting…"
                          : tx.state.phase === "failed"
                            ? "Try again"
                            : COPY[action.kind].cta}
                      </button>
                    </>
                  )}
                </div>
                <Dialog.Close
                  className="icon-btn dialog-close"
                  aria-label="Close"
                  disabled={tx.busy}
                >
                  <X size={18} />
                </Dialog.Close>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

function BackLink() {
  return (
    <Link href="/dashboard" className="back-link">
      <ChevronLeft size={15} />
      All agreements
    </Link>
  );
}

function DetailSkeleton() {
  return (
    <div className="stack-lg" aria-busy="true" aria-label="Loading agreement">
      <div className="stack-sm">
        <Skeleton width="30%" />
        <Skeleton variant="value" width="50%" />
      </div>
      <div className="balance-grid">
        {[0, 1, 2].map((i) => (
          <div className="balance-card" key={i}>
            <Skeleton width="40%" />
            <Skeleton variant="value" width="70%" />
          </div>
        ))}
      </div>
      <div className="card stack">
        {[0, 1, 2].map((i) => (
          <div className="stack-sm" key={i}>
            <Skeleton variant="title" width="45%" />
            <Skeleton width="80%" />
          </div>
        ))}
      </div>
    </div>
  );
}

