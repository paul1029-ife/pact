"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { DollarSign } from "lucide-react";
import { Amount, Badge, Skeleton } from "../ui";
import { date, pct, usd } from "@/lib/insights/format";

type Value = {
  coin: { id: string; symbol: string; name: string };
  illustrative: boolean;
  priceNow: number;
  priceAtFunding: number | null;
  fundingDay: number | null;
  horizons: Record<string, { p5: number; median: number; p95: number; lossOver5: number } | null>;
};
const HORIZONS = [7, 14, 30, 60, 90];

/**
 * Joins Pact's escrow to Payout Risk: what the escrowed tokens were worth at
 * funding, what they're worth now, and the range if release takes longer.
 */
export function EscrowValue({
  address,
  mint,
  decimals,
  totalAmount,
  vaultBalance,
}: {
  address: string;
  mint: string;
  decimals: number;
  totalAmount: bigint;
  vaultBalance: bigint;
}) {
  const { connection } = useConnection();
  const [days, setDays] = useState(30);
  const [state, setState] = useState<{ status: "loading" } | { status: "none"; message: string } | { status: "ok"; value: Value }>(
    { status: "loading" },
  );

  useEffect(() => {
    let live = true;
    (async () => {
      // Funding is the agreement's first transaction (initialize + fund are atomic).
      const sigs = await connection
        .getSignaturesForAddress(new PublicKey(address), { limit: 1000 }, "confirmed")
        .catch(() => []);
      const fundedAt = sigs.at(-1)?.blockTime ?? null;
      const res = await fetch(`/api/insights/escrow-value?mint=${mint}${fundedAt ? `&fundedAt=${fundedAt}` : ""}`);
      const data = await res.json().catch(() => ({}));
      if (!live) return;
      if (!res.ok) setState({ status: "none", message: data.error ?? "Price data is unavailable right now." });
      else setState({ status: "ok", value: data as Value });
    })().catch(() => live && setState({ status: "none", message: "Price data is unavailable right now." }));
    return () => {
      live = false;
    };
  }, [address, mint, connection]);

  const tokens = (n: bigint) => Number(n) / 10 ** decimals;

  return (
    <section className="card" aria-labelledby="value-heading">
      <div className="card-header">
        <h2 id="value-heading" className="card-title inline-icon">
          <DollarSign size={17} /> In dollars
        </h2>
        {state.status === "ok" && state.value.illustrative && (
          <Badge tone="warning">Valued as {state.value.coin.symbol}</Badge>
        )}
      </div>
      {state.status === "loading" && (
        <div className="stack-sm" aria-busy="true">
          <Skeleton width="70%" />
          <Skeleton variant="title" width="50%" />
        </div>
      )}
      {state.status === "none" && <p className="muted small">{state.message}</p>}
      {state.status === "ok" &&
        (() => {
          const v = state.value;
          const total = tokens(totalAmount);
          const remaining = tokens(vaultBalance);
          const then = v.priceAtFunding != null ? total * v.priceAtFunding : null;
          const now = total * v.priceNow;
          const h = v.horizons[days];
          return (
            <div className="stack">
              {v.illustrative && (
                <p className="tiny subtle">
                  Devnet test tokens have no price, so this agreement is valued as if it were paid in{" "}
                  {v.coin.name}, for illustration.
                </p>
              )}
              <dl className="kv">
                {then != null && v.fundingDay && (
                  <div>
                    <dt>At funding, {date(v.fundingDay)}</dt>
                    <dd className="mono">{usd(then)}</dd>
                  </div>
                )}
                <div>
                  <dt>Same tokens today</dt>
                  <dd className="mono">
                    {usd(now)}
                    {then ? <span className={now < then ? "text-danger" : ""}> ({pct(now / then - 1)})</span> : null}
                  </dd>
                </div>
                <div>
                  <dt>Still in escrow</dt>
                  <dd className="mono">{usd(remaining * v.priceNow)}</dd>
                </div>
              </dl>
              {remaining > 0 && h && (
                <div className="stack-sm">
                  <div className="segmented" role="group" aria-label="Time until release">
                    {HORIZONS.map((d) => (
                      <button key={d} aria-pressed={days === d} onClick={() => setDays(d)}>
                        {d}d
                      </button>
                    ))}
                  </div>
                  <p className="small muted">
                    If the rest is released in {days} days, past years say it arrives as{" "}
                    <Amount value={usd(remaining * v.priceNow * (1 + h.median))} /> typically, and{" "}
                    <Amount value={usd(remaining * v.priceNow * (1 + h.p5))} /> in the worst 1 in 20.
                  </p>
                </div>
              )}
              <p className="tiny subtle">
                Data provided by{" "}
                <a className="link" href="https://www.coingecko.com?utm_source=pact&utm_medium=referral" target="_blank" rel="noopener noreferrer">
                  CoinGecko
                </a>
                .{" "}
                <Link className="link" href={`/insights?days=${days}`}>
                  Compare payout tokens
                </Link>
              </p>
            </div>
          );
        })()}
    </section>
  );
}
