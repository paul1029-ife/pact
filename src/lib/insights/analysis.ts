/**
 * Pure analytics for Payout Risk. No I/O: every function takes CoinGecko
 * daily prices and returns numbers, so results are unit-tested and reproducible.
 *
 * A "window" is one hypothetical project: funded at day i, released H days later.
 * Return = price(i + H) / price(i) - 1, i.e. what the escrowed tokens are worth
 * in USD at release versus funding.
 */

export type DailyPrice = { t: number; price: number };

export interface HorizonStats {
  days: number;
  windows: number;
  /** Quantiles of the funding→release USD return. */
  p5: number;
  median: number;
  p95: number;
  /** Share of windows that lost more than 5% / 10% of USD value. */
  lossOver5: number;
  lossOver10: number;
  worst: { from: number; to: number; change: number };
  best: { from: number; to: number; change: number };
}

export interface PegStats {
  /** Largest daily-close distance from $1, as a fraction (0.004 = 0.4%). */
  maxDeviation: number;
  maxDeviationAt: number;
  /** Days whose close was more than 0.5% away from $1. */
  daysOff: number;
  days: number;
}

const DAY = 86_400_000;

/**
 * Normalises CoinGecko `market_chart` prices to one point per UTC day.
 * CoinGecko's daily series may end with an intraday "now" point; the last
 * point per day wins. Non-positive or non-finite prices are dropped.
 */
export function toDaily(points: [number, number][]): DailyPrice[] {
  const byDay = new Map<number, DailyPrice>();
  for (const [t, price] of points) {
    if (!Number.isFinite(t) || !Number.isFinite(price) || price <= 0) continue;
    const day = Math.floor(t / DAY) * DAY;
    byDay.set(day, { t: day, price });
  }
  return [...byDay.values()].sort((a, b) => a.t - b.t);
}

/** Linear-interpolated quantile of a sorted array (q in [0, 1]). */
export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * Math.min(1, Math.max(0, q));
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** Every funding→release window of `days` length across the series. */
export function horizonStats(series: DailyPrice[], days: number): HorizonStats | null {
  if (!Number.isInteger(days) || days < 1 || series.length <= days) return null;
  const changes: { from: number; to: number; change: number }[] = [];
  for (let i = 0; i + days < series.length; i++) {
    const a = series[i];
    const b = series[i + days];
    // Skip windows that span a gap in the data rather than inventing prices.
    if (Math.round((b.t - a.t) / DAY) !== days) continue;
    changes.push({ from: a.t, to: b.t, change: b.price / a.price - 1 });
  }
  if (!changes.length) return null;
  const sorted = changes.map((c) => c.change).sort((x, y) => x - y);
  const worst = changes.reduce((m, c) => (c.change < m.change ? c : m));
  const best = changes.reduce((m, c) => (c.change > m.change ? c : m));
  return {
    days,
    windows: changes.length,
    p5: quantile(sorted, 0.05),
    median: quantile(sorted, 0.5),
    p95: quantile(sorted, 0.95),
    lossOver5: sorted.filter((c) => c < -0.05).length / sorted.length,
    lossOver10: sorted.filter((c) => c < -0.1).length / sorted.length,
    worst,
    best,
  };
}

/** How well a dollar stablecoin held $1 on daily closes. */
export function pegStats(series: DailyPrice[], tolerance = 0.005): PegStats | null {
  if (!series.length) return null;
  let max = series[0];
  let daysOff = 0;
  for (const p of series) {
    if (Math.abs(p.price - 1) > Math.abs(max.price - 1)) max = p;
    if (Math.abs(p.price - 1) > tolerance) daysOff++;
  }
  return {
    maxDeviation: Math.abs(max.price - 1),
    maxDeviationAt: max.t,
    daysOff,
    days: series.length,
  };
}

/** Annualised volatility of daily log returns (√365 scaling). */
export function annualVolatility(series: DailyPrice[]): number {
  if (series.length < 3) return NaN;
  const r: number[] = [];
  for (let i = 1; i < series.length; i++) r.push(Math.log(series[i].price / series[i - 1].price));
  const mean = r.reduce((a, b) => a + b, 0) / r.length;
  const variance = r.reduce((a, b) => a + (b - mean) ** 2, 0) / (r.length - 1);
  return Math.sqrt(variance) * Math.sqrt(365);
}

/** USD outcome of escrowing `amount` USD worth of a token for the horizon. */
export function payoutRange(amount: number, h: Pick<HorizonStats, "p5" | "median" | "p95">) {
  return {
    low: amount * (1 + h.p5),
    typical: amount * (1 + h.median),
    high: amount * (1 + h.p95),
  };
}
