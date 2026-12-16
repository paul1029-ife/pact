/**
 * Pure helpers for CoinGecko on-chain (GeckoTerminal) responses, used to
 * analyse any Solana token, including long-tail tokens without a coin page.
 */
import { toDaily, type DailyPrice } from "./analysis";

export type PoolRow = {
  id: string;
  attributes?: { name?: string; address?: string; reserve_in_usd?: string | null };
};

/** The pool with the most USD liquidity, or null. */
export function pickTopPool(pools: PoolRow[]) {
  let best: { address: string; name: string; reserveUsd: number } | null = null;
  for (const p of pools) {
    const reserve = Number(p.attributes?.reserve_in_usd ?? 0);
    const address = p.attributes?.address ?? p.id.replace(/^solana_/, "");
    if (!address || !Number.isFinite(reserve)) continue;
    if (!best || reserve > best.reserveUsd)
      best = { address, name: p.attributes?.name ?? "pool", reserveUsd: reserve };
  }
  return best;
}

/**
 * GeckoTerminal OHLCV rows are [unix seconds, open, high, low, close, volume],
 * newest first. Returns daily closes, oldest first.
 */
export function ohlcvToDaily(rows: unknown[]): DailyPrice[] {
  const points: [number, number][] = [];
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 5) continue;
    const t = Number(r[0]);
    const close = Number(r[4]);
    if (Number.isFinite(t) && Number.isFinite(close)) points.push([t * 1000, close]);
  }
  return toDaily(points);
}

/** Treats a token as a dollar stablecoin when it has stayed near $1. */
export function looksLikeDollar(series: DailyPrice[]) {
  if (series.length < 14) return false;
  const sorted = series.map((p) => p.price).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return Math.abs(median - 1) < 0.02 && sorted[0] > 0.9 && sorted.at(-1)! < 1.1;
}
