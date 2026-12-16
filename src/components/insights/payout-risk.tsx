"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Check, Code2, Copy, Droplets, FilePlus2, Plus, Share2, ShieldCheck, TrendingDown, Wallet, X } from "lucide-react";
import { Amount, Badge, EmptyState, Skeleton } from "../ui";
import { payoutRange, type HorizonStats } from "@/lib/insights/analysis";
import type { PayoutReport, TokenReport } from "@/lib/insights/report";
import type { MintReport } from "@/lib/insights/token";
import { compactUsd, date, headline, pct, share, tone, usd } from "@/lib/insights/format";

const CG_URL = "https://www.coingecko.com?utm_source=pact&utm_medium=referral";
const GT_URL = "https://www.geckoterminal.com/solana?utm_source=pact&utm_medium=referral";

type Row = { token: TokenReport & { source?: MintReport["source"] }; h: HorizonStats };
/** Range-chart scale is capped so one long-tail token can't flatten the rest. */
const AXIS_MIN = -1;
const AXIS_MAX = 2;

export function PayoutRisk({
  report,
  initialDays,
  initialAmount,
  initialWallet,
  initialMints = [],
}: {
  report: PayoutReport;
  initialDays: number;
  initialAmount: number;
  initialWallet?: string;
  initialMints?: string[];
}) {
  const [days, setDays] = useState(initialDays);
  const [added, setAdded] = useState<MintReport[]>([]);
  const [amountText, setAmountText] = useState(String(initialAmount));
  const [copied, setCopied] = useState(false);
  const [embed, setEmbed] = useState<string | null>(null);
  const [embedCopied, setEmbedCopied] = useState(false);
  const amount = Math.min(1_000_000, Math.max(0, Number(amountText.replace(/[,$\s]/g, "")) || 0));

  const rows: Row[] = useMemo(
    () =>
      [...report.tokens, ...added.filter((a) => !report.tokens.some((t) => t.mint === a.mint))]
        .map((token) => ({ token, h: token.horizons[days] }))
        .filter((r): r is Row => !!r.h)
        .sort((a, b) => b.h.p5 - a.h.p5),
    [report, added, days],
  );
  const tooShort = added.filter((a) => !a.horizons[days]);
  const unavailable = report.tokens.filter((t) => t.error);
  const hl = headline(rows.filter((r) => !r.token.source), days);

  // Shared axis for the range chart, always including 0, capped at −100%…+200%.
  const lo = Math.max(AXIS_MIN, Math.min(0, ...rows.map((r) => r.h.p5)));
  const hi = Math.min(AXIS_MAX, Math.max(0, ...rows.map((r) => r.h.p95)));
  const span = hi - lo || 1;
  const at = (v: number) => `${((Math.min(hi, Math.max(lo, v)) - lo) / span * 100).toFixed(2)}%`;

  const mintsParam = () => (added.length ? `&mint=${added.map((a) => a.mint).join(",")}` : "");
  const pageUrl = () =>
    `${window.location.origin}/insights?days=${days}${amount ? `&amount=${Math.round(amount)}` : ""}${mintsParam()}`;

  return (
    <>
      <div className="page-head">
        <div>
          <Badge tone="accent">New · Payout risk</Badge>
          <h1>What should you get paid in?</h1>
          <p className="measure">
            Pact escrow locks tokens, not dollars. A year of CoinGecko prices shows what each Solana payout token
            would really have been worth by release day.
          </p>
        </div>
      </div>

      <div className="spread insights-controls">
        <div className="segmented" role="group" aria-label="Project length">
          {report.horizons.map((d) => (
            <button key={d} aria-pressed={days === d} onClick={() => setDays(d)}>
              {d} days
            </button>
          ))}
        </div>
        <label className="field insights-amount">
          <span className="field-label">Agreement value (USD at funding)</span>
          <input
            className="input mono"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            aria-describedby="amount-help"
          />
          <span id="amount-help" className="field-help">
            Used to turn returns into dollars. Nothing is sent anywhere.
          </span>
        </label>
      </div>

      {hl && (
        <section className="balance-card is-featured insight-headline" aria-labelledby="headline">
          <span className="balance-label">
            <TrendingDown size={15} /> The headline, last 12 months
          </span>
          <h2 id="headline" className="insight-title">
            {hl.title}
          </h2>
          <p className="muted measure">{hl.body}</p>
          <div className="cluster">
            <a
              className="btn btn-primary btn-sm"
              href={`https://x.com/intent/post?text=${encodeURIComponent(hl.tweet)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                // Build the link with the current origin at click time.
                e.currentTarget.href = `https://x.com/intent/post?text=${encodeURIComponent(hl.tweet)}&url=${encodeURIComponent(pageUrl())}`;
              }}
            >
              <Share2 size={14} /> Share on X
            </a>
            <button
              className="btn btn-secondary btn-sm"
              onClick={async () => {
                await navigator.clipboard.writeText(pageUrl()).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy link"}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              aria-expanded={!!embed}
              onClick={() =>
                setEmbed((open) =>
                  open
                    ? null
                    : `<iframe src="${window.location.origin}/embed?days=${days}&tokens=USDC,SOL,JUP,BONK" width="560" height="420" style="border:0" title="Solana payout risk" loading="lazy"></iframe>`,
                )
              }
            >
              <Code2 size={14} /> Embed chart
            </button>
          </div>
          {embed && (
            <div className="stack-sm">
              <label className="field">
                <span className="field-label">Embed code</span>
                <textarea className="textarea embed-code" readOnly value={embed} onFocus={(e) => e.currentTarget.select()} />
                <span className="field-help">
                  A live chart for newsletters and blogs. It keeps updating after you publish.{" "}
                  <a className="link" href={`/embed?days=${days}`} target="_blank" rel="noopener noreferrer">
                    Preview
                  </a>
                </span>
              </label>
              <div className="cluster">
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={async () => {
                    await navigator.clipboard.writeText(embed).catch(() => undefined);
                    setEmbedCopied(true);
                    setTimeout(() => setEmbedCopied(false), 2000);
                  }}
                >
                  {embedCopied ? <Check size={14} /> : <Copy size={14} />} {embedCopied ? "Copied" : "Copy embed code"}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="card card-flush" aria-labelledby="ranges-heading">
        <div className="card-bar stack-sm">
          <h2 id="ranges-heading" className="card-title">
            {usd(amount)} escrowed for {days} days. What arrives?
          </h2>
          <p className="card-sub">
            Each bar is the range of outcomes across every {days}-day window in the past year: worst 1 in 20 to best 1
            in 20, with the typical outcome marked. Sorted safest first.
          </p>
          <AddToken
            initialMints={initialMints}
            added={added}
            onAdd={(t) => setAdded((all) => [...all.filter((a) => a.mint !== t.mint), t].slice(-5))}
            onRemove={(mint) => setAdded((all) => all.filter((a) => a.mint !== mint))}
          />
        </div>
        <hr className="divider divider-flush" />
        <div className="table-wrap">
          <table className="risk-table">
            <thead>
              <tr>
                <th scope="col">Token</th>
                <th scope="col" className="risk-range-col">
                  Range of outcomes
                </th>
                <th scope="col" className="num">
                  Worst 1 in 20
                </th>
                <th scope="col" className="num">
                  Typical
                </th>
                <th scope="col" className="num">
                  Lost &gt;5%
                </th>
                <th scope="col" className="num">
                  Worst window
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ token, h }) => {
                const range = payoutRange(amount, h);
                return (
                  <tr key={token.id}>
                    <th scope="row">
                      <span className="token-cell">
                        {token.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={token.image} alt="" className="token-logo" />
                        )}
                        <span>
                          <strong>
                            {token.symbol} {token.source && <Badge tone="accent">Added</Badge>}
                          </strong>
                          <small>
                            {token.source ? (
                              <a className="link" href={token.source.url} target="_blank" rel="noopener noreferrer"
                                title={token.source.label}>
                                {token.source.type === "pool" ? "Pool history" : "Coin history"}, {token.history?.days} days
                              </a>
                            ) : token.kind === "stable" ? (
                              "Stablecoin"
                            ) : (
                              token.name
                            )}
                          </small>
                        </span>
                      </span>
                    </th>
                    <td className="risk-range-col">
                      <div
                        className={`range-track is-${tone(h.p5)}`}
                        role="img"
                        aria-label={`${token.symbol}: ${pct(h.p5)} to ${pct(h.p95)}, typical ${pct(h.median)}`}
                        style={
                          {
                            "--lo": at(h.p5),
                            "--hi": at(h.p95),
                            "--mid": at(h.median),
                            "--zero": at(0),
                          } as React.CSSProperties
                        }
                      >
                        <i className="range-zero" />
                        <i className="range-bar" />
                        <i className="range-mid" />
                      </div>
                      <div className="range-labels mono">
                        <span>{pct(h.p5)}</span>
                        <span>{pct(h.p95)}</span>
                      </div>
                    </td>
                    <td className={`num mono ${range.low < amount * 0.95 ? "text-danger" : ""}`}>{usd(range.low)}</td>
                    <td className="num mono">{usd(range.typical)}</td>
                    <td className="num mono">{share(h.lossOver5)}</td>
                    <td className="num mono" title={`${date(h.worst.from)} → ${date(h.worst.to)}`}>
                      <span className={h.worst.change < -0.02 ? "text-danger" : ""}>{pct(h.worst.change)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {tooShort.length > 0 && (
          <p className="attribution">
            Not enough history for {days}-day windows:{" "}
            {tooShort.map((t) => `${t.symbol} (${t.history?.days ?? 0} days)`).join(", ")}. Try a shorter project length.
          </p>
        )}
        {(hi === AXIS_MAX || lo === AXIS_MIN) && (
          <p className="attribution">Bars are capped at −100% and +200%; the figures in each row are exact.</p>
        )}
        <Attribution />
        {added.some((a) => a.source.type === "pool") && <Attribution onchain />}
      </section>

      <div className="split-even">
        <PegPanel tokens={report.tokens.filter((t) => t.kind === "stable")} />
        <LiquidityPanel tokens={report.tokens} note={report.onchainNote} />
      </div>

      <WalletExposure report={report} days={days} initialWallet={initialWallet} />

      <section className="callout">
        <FilePlus2 size={18} />
        <div>
          <strong>Use it in an agreement</strong>
          Pact escrows the token you pick and pays it out milestone by milestone. Choose the payout token with these
          numbers in mind.
          <div className="cluster">
            <Link className="btn btn-secondary btn-sm" href="/agreements/new">
              Create an agreement
            </Link>
            <a className="btn btn-ghost btn-sm" href="/api/insights" target="_blank" rel="noopener noreferrer">
              Raw data (JSON)
            </a>
          </div>
        </div>
      </section>

      <Methodology report={report} days={days} unavailable={unavailable} />
    </>
  );
}

/* ── Any Solana token (the long tail) ──────────────────────────────── */
function AddToken({
  initialMints,
  added,
  onAdd,
  onRemove,
}: {
  initialMints: string[];
  added: MintReport[];
  onAdd: (t: MintReport) => void;
  onRemove: (mint: string) => void;
}) {
  const [mint, setMint] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function analyse(target: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/insights/token?mint=${encodeURIComponent(target)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't analyse this token.");
      onAdd(data as MintReport);
      setMint("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't analyse this token.");
    } finally {
      setBusy(false);
    }
  }

  // Tokens from a shared link (?mint=…) are analysed once on load.
  useEffect(() => {
    // Loads external CoinGecko data for tokens named in the link.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    for (const m of initialMints) void analyse(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the page link in step so the analysis can be shared.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (added.length) url.searchParams.set("mint", added.map((a) => a.mint).join(","));
    else url.searchParams.delete("mint");
    window.history.replaceState(null, "", url);
  }, [added]);

  return (
    <div className="stack-sm">
      <form
        className="wallet-check"
        onSubmit={(e) => {
          e.preventDefault();
          if (mint.trim()) void analyse(mint.trim());
        }}
      >
        <label className="field grow">
          <span className="sr-only">Solana token mint address</span>
          <input
            className="input mono"
            placeholder="Add any Solana token: paste its mint address"
            value={mint}
            onChange={(e) => setMint(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!!error}
          />
        </label>
        <button className="btn btn-secondary" type="submit" disabled={busy || !mint.trim()}>
          <Plus size={15} /> {busy ? "Analysing…" : "Analyse"}
        </button>
      </form>
      {error && (
        <p role="alert" className="tiny text-danger">
          {error}
        </p>
      )}
      {added.length > 0 && (
        <div className="cluster">
          {added.map((a) => (
            <button key={a.mint} className="badge badge-accent token-chip" onClick={() => onRemove(a.mint)}
              aria-label={`Remove ${a.symbol}`}>
              {a.symbol} <X size={12} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      <p className="field-help">
        Works for long-tail tokens too: without a CoinGecko coin page, Pact uses the daily closes of the token&rsquo;s
        deepest Solana pool.
      </p>
    </div>
  );
}

/* ── Attribution (CoinGecko attribution guide) ─────────────────────── */
export function Attribution({ onchain = false }: { onchain?: boolean }) {
  return (
    <p className="attribution">
      {onchain ? (
        <>
          On-chain data provided by{" "}
          <a className="link" href={GT_URL} target="_blank" rel="noopener noreferrer">
            GeckoTerminal
          </a>
        </>
      ) : (
        <>
          Data provided by{" "}
          <a className="link" href={CG_URL} target="_blank" rel="noopener noreferrer">
            CoinGecko
          </a>
        </>
      )}
    </p>
  );
}

/* ── Stablecoin peg ────────────────────────────────────────────────── */
function PegPanel({ tokens }: { tokens: TokenReport[] }) {
  return (
    <section className="card card-flush" aria-labelledby="peg-heading">
      <div className="card-bar stack-sm">
        <h2 id="peg-heading" className="card-title inline-icon">
          <ShieldCheck size={17} /> Did the dollar stay a dollar?
        </h2>
        <p className="card-sub">Largest daily-close distance from $1 in the past year.</p>
      </div>
      <hr className="divider divider-flush" />
      <ul className="kv-list">
        {tokens.map((t) => (
          <li key={t.id}>
            <span>
              <strong>{t.symbol}</strong>
              <small>{t.peg ? `${t.peg.daysOff} of ${t.peg.days} days more than 0.5% off` : "Unavailable"}</small>
            </span>
            {t.peg ? (
              <span className="num">
                <span className={`mono ${t.peg.maxDeviation > 0.005 ? "text-warning" : ""}`}>
                  {(t.peg.maxDeviation * 100).toFixed(2)}%
                </span>
                <small>{date(t.peg.maxDeviationAt)}</small>
              </span>
            ) : (
              <span className="muted">–</span>
            )}
          </li>
        ))}
      </ul>
      <Attribution />
    </section>
  );
}

/* ── Solana DEX liquidity ──────────────────────────────────────────── */
function LiquidityPanel({ tokens, note }: { tokens: TokenReport[]; note: string | null }) {
  const withData = tokens.filter((t) => t.onchain?.liquidityUsd != null);
  return (
    <section className="card card-flush" aria-labelledby="liq-heading">
      <div className="card-bar stack-sm">
        <h2 id="liq-heading" className="card-title inline-icon">
          <Droplets size={17} /> Can you cash out on Solana?
        </h2>
        <p className="card-sub">Liquidity across Solana DEX pools and 24-hour DEX volume for each mint.</p>
      </div>
      <hr className="divider divider-flush" />
      {note || !withData.length ? (
        <EmptyState icon={<Droplets size={22} />} title="On-chain liquidity unavailable">
          <p>{note ?? "No Solana pool data was returned."}</p>
        </EmptyState>
      ) : (
        <ul className="kv-list">
          {[...withData]
            .sort((a, b) => (b.onchain!.liquidityUsd ?? 0) - (a.onchain!.liquidityUsd ?? 0))
            .map((t) => (
              <li key={t.id}>
                <span>
                  <strong>{t.symbol}</strong>
                  <small className="mono">
                    {t.mint.slice(0, 4)}…{t.mint.slice(-4)}
                  </small>
                </span>
                <span className="num">
                  <span className="mono">{compactUsd(t.onchain!.liquidityUsd!)}</span>
                  <small>
                    {t.onchain!.volume24hUsd != null ? `${compactUsd(t.onchain!.volume24hUsd)} 24h volume` : ""}
                  </small>
                </span>
              </li>
            ))}
        </ul>
      )}
      {!note && withData.length > 0 && <Attribution onchain />}
    </section>
  );
}

/* ── Wallet exposure (Solana mainnet, read-only) ───────────────────── */
type Holding = { id: string; symbol: string; amount: number };
function WalletExposure({
  report,
  days,
  initialWallet,
}: {
  report: PayoutReport;
  days: number;
  initialWallet?: string;
}) {
  const wallet = useWallet();
  const [address, setAddress] = useState(initialWallet ?? "");
  const [state, setState] = useState<
    { status: "idle" } | { status: "loading" } | { status: "error"; message: string } | { status: "ok"; address: string; holdings: Holding[] }
  >({ status: "idle" });

  async function check(target: string) {
    setState({ status: "loading" });
    try {
      const res = await fetch(`/api/insights/wallet?address=${encodeURIComponent(target)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't read this wallet.");
      setState({ status: "ok", address: data.address, holdings: data.holdings });
    } catch (e) {
      setState({ status: "error", message: e instanceof Error ? e.message : "Couldn't read this wallet." });
    }
  }

  // A shared link (?wallet=…) runs the check once on load.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initialWallet) void check(initialWallet);
  }, [initialWallet]);

  const byId = new Map(report.tokens.map((t) => [t.id, t]));
  const priced =
    state.status === "ok"
      ? state.holdings
          .map((h) => {
            const t = byId.get(h.id);
            const value = t?.price != null ? h.amount * t.price : null;
            const stats = t?.horizons[days] ?? null;
            return { ...h, value, stats, kind: t?.kind ?? "volatile" };
          })
          .filter((h) => h.value != null)
      : [];
  const total = priced.reduce((n, h) => n + (h.value ?? 0), 0);
  const volatile = priced.filter((h) => h.kind === "volatile").reduce((n, h) => n + (h.value ?? 0), 0);
  // Conservative: assumes every holding hits its own worst 1-in-20 outcome together.
  const downside = priced.reduce((n, h) => n + (h.value ?? 0) * Math.min(0, h.stats?.p5 ?? 0), 0);

  return (
    <section className="card" aria-labelledby="wallet-heading">
      <div className="card-header">
        <div>
          <h2 id="wallet-heading" className="card-title inline-icon">
            <Wallet size={17} /> Check a wallet&rsquo;s payout exposure
          </h2>
          <p className="card-sub">
            Reads balances from Solana mainnet (read-only, nothing to sign) and prices them with CoinGecko.
          </p>
        </div>
      </div>
      <form
        className="wallet-check"
        onSubmit={(e) => {
          e.preventDefault();
          if (address.trim()) void check(address.trim());
        }}
      >
        <label className="field grow">
          <span className="sr-only">Solana wallet address</span>
          <input
            className="input mono"
            placeholder="Paste a Solana wallet address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        <button className="btn btn-secondary" type="submit" disabled={state.status === "loading" || !address.trim()}>
          Check
        </button>
        {wallet.publicKey && (
          <button
            className="btn btn-ghost"
            type="button"
            disabled={state.status === "loading"}
            onClick={() => {
              const a = wallet.publicKey!.toBase58();
              setAddress(a);
              void check(a);
            }}
          >
            Use connected wallet
          </button>
        )}
      </form>

      {state.status === "loading" && (
        <div className="stack-sm mt-4" aria-busy="true">
          <Skeleton variant="title" width="40%" />
          <Skeleton width="70%" />
        </div>
      )}
      {state.status === "error" && (
        <p role="alert" className="callout callout-danger mt-4">
          {state.message}
        </p>
      )}
      {state.status === "ok" &&
        (priced.length === 0 ? (
          <p className="muted small mt-4">
            This wallet holds none of the tokens tracked here on Solana mainnet.
          </p>
        ) : (
          <div className="stack mt-4">
            <div className="balance-grid">
              <div className="balance-card">
                <span className="balance-label">Tracked value</span>
                <Amount className="balance-value" value={usd(total)} />
              </div>
              <div className="balance-card">
                <span className="balance-label">In volatile tokens</span>
                <Amount className="balance-value" value={share(total ? volatile / total : 0)} />
              </div>
              <div className="balance-card">
                <span className="balance-label">Worst 1 in 20, next {days} days</span>
                <Amount className={`balance-value ${downside < 0 ? "text-danger" : ""}`} value={usd(downside)} />
              </div>
            </div>
            <ul className="kv-list">
              {priced
                .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
                .map((h) => (
                  <li key={h.id}>
                    <span>
                      <strong>{h.symbol}</strong>
                      <small className="mono">{h.amount.toLocaleString("en-US", { maximumFractionDigits: 4 })}</small>
                    </span>
                    <span className="num">
                      <span className="mono">{usd(h.value ?? 0, 2)}</span>
                      <small>{h.stats ? `${pct(h.stats.p5)} worst 1 in 20` : ""}</small>
                    </span>
                  </li>
                ))}
            </ul>
            <p className="tiny subtle">
              Downside assumes every holding hits its own worst 1-in-20 outcome at once, so it&rsquo;s a cautious
              figure. Past movement doesn&rsquo;t predict future prices.
            </p>
            <Attribution />
          </div>
        ))}
    </section>
  );
}

/* ── Methodology ───────────────────────────────────────────────────── */
function Methodology({
  report,
  days,
  unavailable,
}: {
  report: PayoutReport;
  days: number;
  unavailable: TokenReport[];
}) {
  const any = report.tokens.find((t) => t.history);
  return (
    <details className="card methodology">
      <summary className="card-title">How these numbers are made</summary>
      <div className="stack-sm small muted mt-4 measure">
        <p>
          Source: CoinGecko <code className="mono">/coins/{"{id}"}/market_chart</code> daily USD prices for the
          past 365 days
          {any?.history ? ` (${date(any.history.from)} to ${date(any.history.to)})` : ""}, plus{" "}
          <code className="mono">/coins/markets</code> for current prices and{" "}
          <code className="mono">/onchain/networks/solana/tokens/multi</code> for Solana DEX liquidity.
        </p>
        <p>
          Each {days}-day window is one hypothetical project: funded at a day&rsquo;s close, released {days} days later.
          The range shows the 5th to 95th percentile of the change in dollar value across all windows; &ldquo;Lost
          &gt;5%&rdquo; is the share of windows that lost more than 5%. Windows overlap, so they aren&rsquo;t independent
          samples.
        </p>
        <p>
          Peg figures use daily closes, so intraday depegs can be larger than shown. JitoSOL also earns staking yield,
          which its price already includes.
        </p>
        <p>
          Updated {new Date(report.generatedAt).toLocaleString("en-GB", { timeZone: "UTC" })} UTC. History refreshes
          every 6 hours, prices every 5 minutes. This is analysis, not financial advice.
        </p>
        {unavailable.length > 0 && (
          <p className="text-warning">
            Not shown right now: {unavailable.map((t) => `${t.symbol} (${t.error})`).join(", ")}.
          </p>
        )}
      </div>
    </details>
  );
}
