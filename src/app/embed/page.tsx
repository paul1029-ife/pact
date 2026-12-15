import type { Metadata } from "next";
import { buildPayoutReport } from "@/lib/insights/report";
import { headline, pct, rowsFor, share, siteOrigin, tone } from "@/lib/insights/format";
import { HORIZONS, PAY_TOKENS } from "@/lib/insights/tokens";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payout risk widget", robots: { index: false } };

/**
 * Embeddable Payout Risk widget for newsletters and blogs. Stays current after
 * publishing (data refreshes every few hours).
 *   <iframe src="https://…/embed?days=30&tokens=USDC,SOL,JUP,BONK" width="560" height="420"></iframe>
 */
export default async function Embed({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; tokens?: string; theme?: string }>;
}) {
  const q = await searchParams;
  const days = HORIZONS.find((h) => String(h) === q.days) ?? 30;
  const wanted = (q.tokens ?? "USDC,SOL,JUP,BONK")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => PAY_TOKENS.some((t) => t.symbol.toUpperCase() === s))
    .slice(0, 8);
  const theme = q.theme === "light" ? "light" : "dark";
  const origin = siteOrigin();

  const report = await buildPayoutReport().catch(() => null);
  const all = report ? rowsFor(report.tokens, days) : [];
  const rows = all.filter((r) => wanted.includes(r.token.symbol.toUpperCase()));
  const hl = headline(all, days);
  const lo = Math.min(0, ...rows.map((r) => r.h.p5));
  const hi = Math.max(0, ...rows.map((r) => r.h.p95));
  const at = (v: number) => `${(((v - lo) / (hi - lo || 1)) * 100).toFixed(2)}%`;
  const body = !rows.length ? (
    <p className="embed-note">Market data is unavailable right now.</p>
  ) : (
    <>
      <p className="embed-kicker">Payout risk · {days}-day projects · last 12 months</p>
      {hl && <h1 className="embed-title">{hl.title}</h1>}
      <ul className="embed-rows">
        {rows.map(({ token, h }) => (
          <li key={token.id}>
            <strong>{token.symbol}</strong>
            <div
              className={`range-track is-${tone(h.p5)}`}
              role="img"
              aria-label={`${token.symbol}: ${pct(h.p5)} to ${pct(h.p95)}, typical ${pct(h.median)}`}
              style={{ "--lo": at(h.p5), "--hi": at(h.p95), "--mid": at(h.median), "--zero": at(0) } as React.CSSProperties}
            >
              <i className="range-zero" />
              <i className="range-bar" />
              <i className="range-mid" />
            </div>
            <span className="mono">{share(h.lossOver5)} lost &gt;5%</span>
          </li>
        ))}
      </ul>
      <p className="embed-note">Bars: worst 1 in 20 to best 1 in 20 of every {days}-day funding-to-release window.</p>
    </>
  );

  return (
    <main data-theme={theme} className="embed">
      {body}
      <footer className="embed-foot">
        <span>
          Data provided by{" "}
          <a className="link" href="https://www.coingecko.com?utm_source=pact&utm_medium=referral" target="_blank" rel="noopener noreferrer">
            CoinGecko
          </a>
        </span>
        <a className="link" href={`${origin}/insights?days=${days}`} target="_blank" rel="noopener noreferrer">
          Full analysis on Pact
        </a>
      </footer>
    </main>
  );
}
