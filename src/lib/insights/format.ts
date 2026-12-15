/**
 * Formatting and the generated headline, shared by the Payout Risk page,
 * its share image and the embeddable widget so all three say the same thing.
 */
import type { HorizonStats } from "./analysis";
import type { PayToken } from "./tokens";

export const usd = (n: number, digits = 0) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
export const compactUsd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
/** Signed percent change, e.g. "−4.2%". */
export const pct = (n: number, digits = 1) => {
  const v = Math.abs(n * 100).toFixed(digits);
  return `${Number(v) === 0 ? "" : n > 0 ? "+" : "−"}${v}%`;
};
/** Unsigned size of a move, e.g. "0.3%". */
export const size = (n: number, digits = 1) => `${Math.abs(n * 100).toFixed(digits)}%`;
export const share = (n: number) => `${Math.round(n * 100)}%`;
export const date = (t: number) =>
  new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const tone = (p5: number) => (p5 < -0.1 ? "danger" : p5 < -0.02 ? "warning" : "success");

export type HeadlineRow = { token: Pick<PayToken, "symbol" | "kind">; h: HorizonStats };

/** The shareable sentence, written from the numbers for one project length. */
export function headline(rows: HeadlineRow[], days: number) {
  const vol = rows.find((r) => r.token.symbol === "SOL") ?? rows.find((r) => r.token.kind === "volatile");
  const stable = rows.find((r) => r.token.symbol === "USDC") ?? rows.find((r) => r.token.kind === "stable");
  if (!vol || !stable) return null;
  const v = vol.h;
  const stableMove = size(Math.max(Math.abs(stable.h.worst.change), Math.abs(stable.h.best.change)));
  return {
    title: `Paid in ${vol.token.symbol}, ${share(v.lossOver5)} of ${days}-day projects lost more than 5% before release.`,
    short: `${share(v.lossOver5)} of ${days}-day ${vol.token.symbol} payouts lost >5%`,
    body: `Across ${v.windows} funding-to-release windows in the last year, the worst ${vol.token.symbol} payout lost ${pct(v.worst.change, 0)} (${date(v.worst.from)} → ${date(v.worst.to)}). The same project paid in ${stable.token.symbol} never moved more than ${stableMove}.`,
    tweet: `Freelancing on Solana? Paid in ${vol.token.symbol}, ${share(v.lossOver5)} of ${days}-day projects lost >5% of their dollar value before payday (worst: ${pct(v.worst.change, 0)}). In ${stable.token.symbol}: under ${stableMove}.`,
    vol,
    stable,
  };
}

/** Tokens with stats for a project length, safest first. */
export function rowsFor<T extends Pick<PayToken, "symbol" | "kind"> & { horizons: Record<number, HorizonStats | null> }>(
  tokens: T[],
  days: number,
) {
  return tokens
    .map((token) => ({ token, h: token.horizons[days] }))
    .filter((r): r is { token: T; h: HorizonStats } => !!r.h)
    .sort((a, b) => b.h.p5 - a.h.p5);
}

/** Public origin for absolute links (share images, embeds). */
export function siteOrigin() {
  if (process.env.APP_URL) return new URL(process.env.APP_URL).origin;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://127.0.0.1:3000";
}
