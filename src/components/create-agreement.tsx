"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import {
  Check,
  History,
  LockKeyhole,
  Plus,
  ShieldAlert,
  Trash2,
  TrendingDown,
} from "lucide-react";
import { WalletControl } from "./wallet-provider";
import { Amount, ButtonLink, NumberTicker } from "./ui";
import { TxStatus, useTransaction } from "./tx";
import {
  agreementMetadataSchema,
  commitmentHash,
  tokenAmountToBaseUnits,
  type AgreementMetadata,
} from "@/lib/validation";
import {
  createAndFundAgreement,
  deriveAgreementAddress,
  getConnection,
  isChainConfigured,
} from "@/lib/chain";
import {
  authenticate,
  formatTokens,
  messageOf,
  saveMetadata,
  shortAddress,
} from "@/lib/api-client";

type DraftMilestone = {
  title: string;
  description: string;
  amount: string;
  deadline: string;
};
const blank = (): DraftMilestone => ({
  title: "",
  description: "",
  amount: "",
  deadline: "",
});
const STEPS = ["Agreement", "Milestones", "Review and fund"];
const MAX_MILESTONES = 8;

export function CreateAgreement() {
  const wallet = useWallet();
  const tx = useTransaction();
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [freelancer, setFreelancer] = useState("");
  const [milestones, setMilestones] = useState<DraftMilestone[]>([
    blank(),
    blank(),
  ]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState("");
  const [recovery, setRecovery] = useState("");
  const [accepted, setAccepted] = useState(false);
  const decimals = Number(process.env.NEXT_PUBLIC_TOKEN_DECIMALS || 6);
  const symbol = process.env.NEXT_PUBLIC_TOKEN_SYMBOL || "TOKEN";
  const mint = process.env.NEXT_PUBLIC_TOKEN_MINT || "";
  const me = wallet.publicKey?.toBase58();
  const journalKey = me ? `pact:funding:${me}` : "";

  useEffect(() => {
    if (!journalKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(journalKey) || "null");
      // Restore a pending funding attempt after a reload (external state).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved?.address) setRecovery(saved.address);
    } catch {
      /* Corrupt journal data never authorizes a transaction. */
    }
  }, [journalKey]);

  let total = 0n;
  try {
    total = milestones.reduce(
      (sum, m) => sum + BigInt(tokenAmountToBaseUnits(m.amount, decimals)),
      0n,
    );
  } catch {
    /* Incomplete amounts aren't totalled. */
  }

  const update = (i: number, key: keyof DraftMilestone, value: string) =>
    setMilestones((all) =>
      all.map((m, ix) => (ix === i ? { ...m, [key]: value } : m)),
    );

  function next() {
    setError("");
    try {
      if (step === 0) {
        if (title.trim().length < 3)
          throw new Error("Give the agreement a title of at least 3 characters.");
        if (description.trim().length < 10)
          throw new Error("Describe the scope in at least 10 characters.");
        let recipient: PublicKey;
        try {
          recipient = new PublicKey(freelancer);
        } catch {
          throw new Error("Enter a valid Solana wallet address for the freelancer.");
        }
        if (!PublicKey.isOnCurve(recipient.toBytes()) || recipient.equals(PublicKey.default))
          throw new Error(
            "Use the freelancer’s wallet address, not a program or token account.",
          );
        if (freelancer === me)
          throw new Error("The freelancer needs a different wallet from yours.");
      } else {
        milestones.forEach((m, i) => {
          if (m.title.trim().length < 2)
            throw new Error(`Give milestone ${i + 1} a title.`);
          try {
            tokenAmountToBaseUnits(m.amount, decimals);
          } catch {
            throw new Error(`Milestone ${i + 1} needs an amount above zero.`);
          }
        });
      }
      setStep((s) => Math.min(2, s + 1));
    } catch (e) {
      setError(messageOf(e));
    }
  }

  function metadata(): AgreementMetadata {
    return agreementMetadataSchema.parse({
      version: 1,
      title,
      description,
      client: me,
      freelancer,
      mint,
      milestones: milestones.map((m) => ({
        ...m,
        amount: tokenAmountToBaseUnits(m.amount, decimals),
        deadline: m.deadline || null,
      })),
    });
  }

  async function create() {
    if (!wallet.publicKey || !wallet.signTransaction)
      return setError("Connect a wallet that can sign transactions.");
    if (!isChainConfigured() || !mint)
      return setError("Devnet isn’t configured. No transaction was requested.");
    setError("");
    setNote("");
    setBusy(true);
    let address = "";
    try {
      const data = metadata();
      setNote("Sign the sign-in message so Pact can save the agreement details. It doesn’t move funds.");
      await authenticate(wallet);
      setNote("");
      const idHex = Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
        v.toString(16).padStart(2, "0"),
      ).join("");
      address = deriveAgreementAddress(wallet.publicKey, idHex).toBase58();
      // Journal before signing so a reload mid-flight can be recovered.
      localStorage.setItem(`pact:recovery:${address}`, JSON.stringify({ address, metadata: data }));
      localStorage.setItem(journalKey, JSON.stringify({ version: 2, address }));
      setRecovery(address);
      const signer = { publicKey: wallet.publicKey, signTransaction: wallet.signTransaction };
      const commitmentHex = await commitmentHash(data);
      const signature = await tx.run(
        "Funding",
        async (onProgress) =>
          (
            await createAndFundAgreement(
              signer,
              {
                idHex,
                freelancer: new PublicKey(freelancer),
                mint: new PublicKey(mint),
                commitmentHex,
                amounts: data.milestones.map((m) => BigInt(m.amount)),
              },
              (p) => {
                localStorage.setItem(
                  journalKey,
                  JSON.stringify({
                    version: 2,
                    address,
                    signature: p.signature,
                    lastValidBlockHeight: p.lastValidBlockHeight,
                  }),
                );
                onProgress(p);
              },
            )
          ).signature,
        {
          success: "Agreement funded",
          successDetail: `${formatTokens(total, decimals)} ${symbol} is now in escrow.`,
        },
      );
      if (!signature) {
        const journal = JSON.parse(localStorage.getItem(journalKey) || "{}");
        if (!journal.signature) {
          // Rejected or failed before broadcast: nothing to recover.
          localStorage.removeItem(journalKey);
          localStorage.removeItem(`pact:recovery:${address}`);
          setRecovery("");
        }
        return;
      }
      localStorage.setItem(journalKey, JSON.stringify({ version: 2, address, signature }));
      try {
        await saveMetadata(address, data);
        localStorage.removeItem(`pact:recovery:${address}`);
        localStorage.removeItem(journalKey);
      } catch {
        setNote("Funded. The details didn’t save; you can restore them from the agreement page.");
      }
      setCreated(address);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function verifyAndReset() {
    if (!recovery || !journalKey) return;
    setBusy(true);
    setError("");
    try {
      const attempt = JSON.parse(localStorage.getItem(journalKey) || "{}");
      const rpc = getConnection();
      if (await rpc.getAccountInfo(new PublicKey(recovery), "confirmed"))
        throw new Error(
          "This agreement exists on-chain. Open it and restore its details instead of funding again.",
        );
      const status = attempt.signature
        ? (await rpc.getSignatureStatuses([attempt.signature], { searchTransactionHistory: true }))
            .value[0]
        : null;
      const expired =
        attempt.lastValidBlockHeight &&
        (await rpc.getBlockHeight("confirmed")) > attempt.lastValidBlockHeight;
      const neverSent = attempt.version === 2 && !attempt.signature && !attempt.lastValidBlockHeight;
      if (status && !status.err)
        throw new Error("That transaction confirmed. Give the RPC a moment, then open the agreement.");
      if (!status?.err && !expired && !neverSent)
        throw new Error("The transaction could still confirm. Check again in a minute.");
      localStorage.removeItem(`pact:recovery:${recovery}`);
      localStorage.removeItem(journalKey);
      setRecovery("");
      tx.reset();
      setNote("The earlier attempt didn’t create an escrow. You can fund again safely.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  if (created)
    return (
      <section className="card">
        <div className="success">
          <span className="success-icon">
            <Check size={28} />
          </span>
          <h1 className="card-title">Agreement funded</h1>
          <p className="muted measure">
            <Amount value={formatTokens(total, decimals)} unit={symbol} /> is
            held in escrow. Share the agreement address with your freelancer.
          </p>
          <p className="address">{created}</p>
          {note && <p className="callout callout-warning">{note}</p>}
          <TxStatus state={tx.state} />
          <ButtonLink href={`/agreements/${created}`}>Open agreement</ButtonLink>
        </div>
      </section>
    );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>New agreement</h1>
          <p>Agree on the work, then fund every milestone in one transaction.</p>
        </div>
      </div>
      {!isChainConfigured() && (
        <div className="callout callout-warning" role="status">
          <ShieldAlert size={18} />
          <div>
            <strong>Funding is unavailable on this deployment</strong>
            No escrow program or test-token mint is configured. You can draft
            the agreement, but nothing can be signed or sent.
          </div>
        </div>
      )}
      <div className="split">
        <section className="card">
          <ol className="stepper" aria-label="Progress">
            {STEPS.map((name, i) => (
              <li
                key={name}
                className={step > i ? "is-done" : ""}
                aria-current={step === i ? "step" : undefined}
              >
                {name}
              </li>
            ))}
          </ol>
          <form
            className="stack-lg"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (step < 2) next();
              else if (!busy && accepted && !recovery) void create();
            }}
          >
            {step === 0 && (
              <>
                <label className="field">
                  <span className="field-label">Title</span>
                  <input
                    className="input"
                    autoFocus
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Brand identity for Forma"
                    maxLength={120}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Scope</span>
                  <textarea
                    className="textarea"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What will be delivered, and what does done look like?"
                    rows={4}
                    maxLength={8000}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Freelancer’s wallet</span>
                  <input
                    className="input mono"
                    value={freelancer}
                    onChange={(e) => setFreelancer(e.target.value.trim())}
                    placeholder="Solana address"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <span className="field-help">
                    Released payments go here. Confirm it with the freelancer.
                  </span>
                </label>
              </>
            )}

            {step === 1 && (
              <>
                {milestones.map((m, i) => (
                  <fieldset className="fieldset stack" key={i}>
                    <legend>Milestone {i + 1}</legend>
                    <div className="spread">
                      <label className="field grow">
                        <span className="field-label">Title</span>
                        <input
                          className="input"
                          value={m.title}
                          onChange={(e) => update(i, "title", e.target.value)}
                          placeholder={i === 0 ? "Discovery and direction" : "Design and delivery"}
                          maxLength={100}
                        />
                      </label>
                      {milestones.length > 1 && (
                        <button
                          className="icon-btn"
                          type="button"
                          aria-label={`Remove milestone ${i + 1}`}
                          onClick={() => setMilestones((all) => all.filter((_, ix) => ix !== i))}
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                    <label className="field">
                      <span className="field-label">Acceptance criteria</span>
                      <textarea
                        className="textarea"
                        value={m.description}
                        onChange={(e) => update(i, "description", e.target.value)}
                        placeholder="What will be reviewed?"
                        rows={2}
                        maxLength={2000}
                      />
                    </label>
                    <div className="form-grid">
                      <label className="field">
                        <span className="field-label">Amount ({symbol})</span>
                        <input
                          className="input mono"
                          inputMode="decimal"
                          value={m.amount}
                          onChange={(e) => update(i, "amount", e.target.value)}
                          placeholder="0.00"
                        />
                      </label>
                      <label className="field">
                        <span className="field-label">
                          Target date <span className="muted">(optional)</span>
                        </span>
                        <input
                          className="input"
                          type="date"
                          value={m.deadline}
                          onChange={(e) => update(i, "deadline", e.target.value)}
                        />
                      </label>
                    </div>
                  </fieldset>
                ))}
                {milestones.length < MAX_MILESTONES && (
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={() => setMilestones((all) => [...all, blank()])}
                  >
                    <Plus size={16} /> Add milestone
                  </button>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <div className="stack-sm">
                  <h2 className="card-title">{title}</h2>
                  <p className="muted small measure">{description}</p>
                </div>
                <dl className="kv">
                  <div>
                    <dt>Freelancer</dt>
                    <dd className="address">{freelancer}</dd>
                  </div>
                  {milestones.map((m, i) => (
                    <div key={i}>
                      <dt>
                        {i + 1}. {m.title}
                      </dt>
                      <dd>
                        <Amount value={formatTokens(tokenAmountToBaseUnits(m.amount, decimals), decimals)} unit={symbol} />
                      </dd>
                    </div>
                  ))}
                  <div>
                    <dt>Total to escrow</dt>
                    <dd>
                      <Amount value={formatTokens(total, decimals)} unit={symbol} />
                    </dd>
                  </div>
                </dl>
                <div className="callout">
                  <LockKeyhole size={18} />
                  <div>
                    <strong>What you’re authorizing</strong>
                    The full total moves into escrow now. Only you can release a
                    milestone. Remaining funds come back only if you and the
                    freelancer both agree. Target dates don’t trigger payouts.
                    Your wallet shows the SOL network fee before you sign.
                  </div>
                </div>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={(e) => setAccepted(e.target.checked)}
                  />
                  I’ve checked the freelancer’s address and understand funded
                  tokens can’t be withdrawn on my own.
                </label>
                {!wallet.connected && <WalletControl block />}
              </>
            )}

            {error && (
              <div role="alert" className="callout callout-danger">
                <ShieldAlert size={18} />
                <div>{error}</div>
              </div>
            )}
            {note && <p className="callout" role="status">{note}</p>}
            <TxStatus state={tx.state} />

            {recovery && !created && (
              <div className="callout callout-warning">
                <History size={18} />
                <div>
                  <strong>A funding attempt is still pending</strong>
                  Check agreement{" "}
                  <Link className="link" href={`/agreements/${recovery}`}>
                    {shortAddress(recovery)}
                  </Link>{" "}
                  before trying again. Its details are saved in this browser.
                  <div className="cluster">
                    <button
                      className="btn btn-secondary btn-sm"
                      type="button"
                      disabled={busy}
                      onClick={() => void verifyAndReset()}
                    >
                      Check and reset
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="spread">
              {step > 0 ? (
                <button
                  className="btn btn-ghost"
                  type="button"
                  onClick={() => {
                    setStep((s) => s - 1);
                    setError("");
                  }}
                  disabled={busy || !!recovery}
                >
                  Back
                </button>
              ) : (
                <span />
              )}
              <button
                className="btn btn-primary"
                type="submit"
                disabled={busy || (step === 2 && (!accepted || !wallet.connected || !!recovery))}
              >
                {busy ? "Waiting for wallet…" : step === 2 ? "Fund escrow" : "Continue"}
              </button>
            </div>
          </form>
        </section>

        <aside className="split-aside">
          <section className="balance-card is-featured" aria-label="Summary">
            <span className="balance-label">
              <LockKeyhole size={15} /> Total commitment
            </span>
            <Amount
              className="balance-value"
              value={<NumberTicker value={formatTokens(total, decimals)} />}
              unit={symbol}
            />
            <div className="meter-segments" aria-hidden="true">
              {milestones.map((_, i) => (
                <i key={i} />
              ))}
            </div>
            <span className="balance-note">
              {milestones.length} milestone{milestones.length === 1 ? "" : "s"}, funded together
            </span>
          </section>
          <Link className="callout" href="/insights?days=30">
            <TrendingDown size={18} />
            <div>
              <strong>Picking a payout token?</strong>
              Escrow locks tokens, not dollars. See how each Solana token held
              its value over past projects.
            </div>
          </Link>
          <p className="tiny subtle">
            Devnet only. The escrow program hasn’t had an independent audit.
            Never use real funds.
          </p>
        </aside>
      </div>
    </>
  );
}
