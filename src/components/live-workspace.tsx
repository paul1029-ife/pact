"use client";
import Link from "next/link";
import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  CheckCheck,
  FilePlus2,
  LockKeyhole,
  RefreshCw,
  Send,
  Settings2,
  Wallet,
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
} from "./ui";
import { useAgreements } from "@/lib/hooks";
import { formatTokens, shortAddress } from "@/lib/api-client";
import { agreementTone, agreementLabel } from "@/lib/status";

type Filter = "all" | "client" | "freelancer";

export function LiveWorkspace() {
  const wallet = useWallet();
  const { data, error, loading, refresh, configured } = useAgreements();
  const [filter, setFilter] = useState<Filter>("all");
  const address = wallet.publicKey?.toBase58();
  const symbol = process.env.NEXT_PUBLIC_TOKEN_SYMBOL || "TOKEN";

  const head = (
    <div className="page-head">
      <div>
        <h1>Agreements</h1>
        <p>Escrow balances are read straight from Solana.</p>
      </div>
      <div className="cluster">
        {wallet.connected && configured && (
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => void refresh()}
            disabled={loading}
            aria-label="Refresh from Solana"
          >
            <RefreshCw size={15} className={loading ? "spin" : ""} />
            Refresh
          </button>
        )}
        <ButtonLink href="/agreements/new">
          <FilePlus2 size={16} />
          New agreement
        </ButtonLink>
      </div>
    </div>
  );

  if (!wallet.connected)
    return (
      <>
        {head}
        <section className="card">
          <EmptyState
            icon={<Wallet size={22} />}
            title="Connect a wallet to see your agreements"
            actions={
              <>
                <WalletControl />
                <ButtonLink href="/demo" variant="ghost">
                  Try the sample workspace
                </ButtonLink>
              </>
            }
          >
            <p>
              Pact lists every agreement where your wallet is the client or the
              freelancer.
            </p>
          </EmptyState>
        </section>
      </>
    );

  if (!configured)
    return (
      <>
        {head}
        <section className="card">
          <EmptyState
            icon={<Settings2 size={22} />}
            title="The escrow program isn’t configured yet"
            actions={
              <ButtonLink href="/demo" variant="secondary">
                Try the sample workspace
              </ButtonLink>
            }
          >
            <p>
              Set <code className="mono">NEXT_PUBLIC_ESCROW_PROGRAM_ID</code>{" "}
              and <code className="mono">NEXT_PUBLIC_TOKEN_MINT</code>, then
              restart the app. No funds have moved.
            </p>
          </EmptyState>
        </section>
      </>
    );

  const agreements = (data ?? []).filter(
    (a) => a.mint === process.env.NEXT_PUBLIC_TOKEN_MINT,
  );
  const decimals =
    agreements[0]?.mintDecimals ??
    Number(process.env.NEXT_PUBLIC_TOKEN_DECIMALS || 6);
  const sum = (list: typeof agreements, pick: (a: (typeof agreements)[number]) => bigint) =>
    list.reduce((n, a) => n + pick(a), 0n);
  const held = sum(agreements, (a) => a.vaultBalance);
  const received = sum(
    agreements.filter((a) => a.freelancer === address),
    (a) => a.releasedAmount,
  );
  const released = sum(
    agreements.filter((a) => a.client === address),
    (a) => a.releasedAmount,
  );
  const toReview = agreements
    .filter((a) => a.client === address && !a.refundRequester)
    .reduce(
      (n, a) => n + a.milestones.filter((m) => m.submitted && !m.released).length,
      0,
    );
  const visible = agreements.filter(
    (a) => filter === "all" || a[filter] === address,
  );
  const firstLoad = loading && !data;

  return (
    <>
      {head}
      <div className="balance-grid">
        <BalanceCard
          featured
          icon={<LockKeyhole size={15} />}
          label="Held in escrow"
          value={formatTokens(held, decimals)}
          unit={symbol}
          note={`Across ${agreements.length} agreement${agreements.length === 1 ? "" : "s"}`}
          loading={firstLoad}
        />
        <BalanceCard
          icon={<CheckCheck size={15} />}
          label="Received"
          value={formatTokens(received, decimals)}
          unit={symbol}
          note="Paid to you as freelancer"
          loading={firstLoad}
        />
        <BalanceCard
          icon={<Send size={15} />}
          label="Released"
          value={formatTokens(released, decimals)}
          unit={symbol}
          note="Approved by you as client"
          loading={firstLoad}
        />
      </div>

      {toReview > 0 && (
        <div className="callout callout-warning" role="status">
          <CheckCheck size={18} />
          <div>
            <strong>
              {toReview} milestone{toReview === 1 ? " is" : "s are"} waiting for
              your review
            </strong>
            Open the agreement and check the deliverable before you release
            payment.
          </div>
        </div>
      )}

      <section className="card card-flush" aria-labelledby="agreements-heading">
        <div className="spread card-bar">
          <h2 id="agreements-heading" className="card-title">
            Your positions
          </h2>
          <div className="segmented" role="group" aria-label="Filter by role">
            {(
              [
                ["all", "All"],
                ["client", "As client"],
                ["freelancer", "As freelancer"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <hr className="divider divider-flush" />
        {error ? (
          <ErrorState message={error} onRetry={() => void refresh()} />
        ) : firstLoad ? (
          <div className="position-list" aria-busy="true" aria-label="Loading agreements">
            {[0, 1, 2].map((i) => (
              <div className="position" key={i}>
                <div className="stack-sm">
                  <Skeleton variant="title" width="40%" />
                  <Skeleton width="25%" />
                </div>
                <Skeleton variant="title" width="30%" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<FilePlus2 size={22} />}
            title={
              filter === "all"
                ? "No agreements yet"
                : `No agreements ${filter === "client" ? "as client" : "as freelancer"}`
            }
            actions={<ButtonLink href="/agreements/new">Create an agreement</ButtonLink>}
          >
            <p>Agreements appear here once they’re confirmed on Solana.</p>
          </EmptyState>
        ) : (
          <div className="position-list">
            {visible.map((a) => {
              const done = a.milestones.filter((m) => m.released).length;
              return (
                <Link
                  className="position"
                  key={a.address}
                  href={`/agreements/${a.address}`}
                >
                  <div className="stack-sm">
                    <span className="position-title">
                      Agreement <span className="mono">{shortAddress(a.address)}</span>
                    </span>
                    <span className="position-meta">
                      {a.client === address ? "You’re the client" : "You’re the freelancer"}
                      , {done} of {a.milestones.length} milestones paid
                    </span>
                  </div>
                  <div className="position-amount">
                    <Amount
                      value={formatTokens(a.vaultBalance, a.mintDecimals)}
                      unit={symbol}
                    />
                    <div className="tiny subtle">in escrow</div>
                  </div>
                  <Badge tone={agreementTone(a)}>{agreementLabel(a)}</Badge>
                  <div className="meter-segments" aria-hidden="true">
                    {a.milestones.map((m, i) => (
                      <i
                        key={i}
                        className={m.released ? "is-done" : m.submitted ? "is-review" : ""}
                      />
                    ))}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

function BalanceCard({
  icon,
  label,
  value,
  unit,
  note,
  featured,
  loading,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit: string;
  note: string;
  featured?: boolean;
  loading?: boolean;
}) {
  return (
    <div className={`balance-card ${featured ? "is-featured" : ""}`}>
      <span className="balance-label">
        {icon}
        {label}
      </span>
      {loading ? (
        <Skeleton variant="value" width="60%" />
      ) : (
        <Amount
          className="balance-value"
          value={<NumberTicker value={value} />}
          unit={unit}
        />
      )}
      <span className="balance-note">{note}</span>
    </div>
  );
}
