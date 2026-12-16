import test from "node:test";
import assert from "node:assert/strict";
import {
  annualVolatility,
  horizonStats,
  payoutRange,
  pegStats,
  quantile,
  toDaily,
} from "../src/lib/insights/analysis";

const DAY = 86_400_000;
const series = (prices: number[], start = Date.UTC(2026, 0, 1)) =>
  prices.map((price, i) => ({ t: start + i * DAY, price }));

test("toDaily keeps the last point per UTC day and drops bad prices", () => {
  const d0 = Date.UTC(2026, 0, 1);
  const out = toDaily([
    [d0, 10],
    [d0 + 3_600_000, 11], // same day, later point wins
    [d0 + DAY, 0], // dropped
    [d0 + 2 * DAY, Number.NaN], // dropped
    [d0 + 3 * DAY, 12],
  ]);
  assert.deepEqual(out, [
    { t: d0, price: 11 },
    { t: d0 + 3 * DAY, price: 12 },
  ]);
});

test("quantile interpolates and handles the ends", () => {
  assert.equal(quantile([1, 2, 3, 4, 5], 0), 1);
  assert.equal(quantile([1, 2, 3, 4, 5], 1), 5);
  assert.equal(quantile([1, 2, 3, 4, 5], 0.5), 3);
  assert.equal(quantile([0, 10], 0.25), 2.5);
  assert.ok(Number.isNaN(quantile([], 0.5)));
});

test("horizonStats measures every funding→release window", () => {
  // Price doubles then halves: windows of 1 day are +100% and -50%.
  const h = horizonStats(series([1, 2, 1]), 1)!;
  assert.equal(h.windows, 2);
  assert.equal(h.worst.change, -0.5);
  assert.equal(h.best.change, 1);
  assert.equal(h.lossOver5, 0.5);
  assert.equal(h.lossOver10, 0.5);
  assert.equal(h.median, 0.25);
});

test("horizonStats skips windows across data gaps and rejects short series", () => {
  const s = [...series([1, 1]), { t: Date.UTC(2026, 0, 10), price: 2 }];
  const h = horizonStats(s, 1)!;
  assert.equal(h.windows, 1, "the 1→10 Jan jump is not a 1-day window");
  assert.equal(horizonStats(series([1, 2]), 5), null);
  assert.equal(horizonStats(series([1, 2, 3]), 0), null);
});

test("a flat stablecoin has zero risk and a clean peg", () => {
  const flat = series(Array(40).fill(1));
  const h = horizonStats(flat, 30)!;
  assert.equal(h.p5, 0);
  assert.equal(h.lossOver5, 0);
  const peg = pegStats(flat)!;
  assert.equal(peg.maxDeviation, 0);
  assert.equal(peg.daysOff, 0);
  assert.equal(annualVolatility(flat), 0);
});

test("pegStats finds the worst depeg and counts days off peg", () => {
  const peg = pegStats(series([1, 0.998, 0.987, 1.001, 1.006]))!;
  assert.ok(Math.abs(peg.maxDeviation - 0.013) < 1e-12);
  assert.equal(peg.maxDeviationAt, Date.UTC(2026, 0, 3));
  assert.equal(peg.daysOff, 2);
});

test("payoutRange converts returns to USD at release", () => {
  assert.deepEqual(payoutRange(1000, { p5: -0.2, median: 0, p95: 0.1 }), {
    low: 800,
    typical: 1000,
    high: 1100,
  });
});

import { headline, pct, rowsFor, share } from "../src/lib/insights/format";

test("pct signs changes and never shows −0.0%", () => {
  assert.equal(pct(0.123), "+12.3%");
  assert.equal(pct(-0.05), "−5.0%");
  assert.equal(pct(-0.00004), "0.0%");
  assert.equal(pct(-0.36, 0), "−36%");
  assert.equal(share(0.428), "43%");
});

test("headline is written from the numbers and rows sort safest first", () => {
  const sol = horizonStats(series([100, 90, 95, 80, 120, 100]), 1)!;
  const usdc = horizonStats(series([1, 1, 1.001, 0.999, 1, 1]), 1)!;
  const rows = rowsFor(
    [
      { symbol: "SOL", kind: "volatile" as const, horizons: { 1: sol } },
      { symbol: "USDC", kind: "stable" as const, horizons: { 1: usdc } },
    ],
    1,
  );
  assert.deepEqual(rows.map((r) => r.token.symbol), ["USDC", "SOL"]);
  const hl = headline(rows, 1)!;
  assert.equal(hl.title, `Paid in SOL, ${share(sol.lossOver5)} of 1-day projects lost more than 5% before release.`);
  assert.match(hl.body, /worst SOL payout lost −17%/);
  assert.match(hl.body, /USDC never moved more than 0\.2%/);
});

import { looksLikeDollar, ohlcvToDaily, pickTopPool } from "../src/lib/insights/onchain";

test("pickTopPool chooses the deepest pool and strips the network prefix", () => {
  const top = pickTopPool([
    { id: "solana_A", attributes: { name: "X / SOL", reserve_in_usd: "155" } },
    { id: "solana_B", attributes: { name: "X / USDC", reserve_in_usd: "223204.5" } },
    { id: "solana_C", attributes: { name: "bad", reserve_in_usd: "not a number" } },
  ])!;
  assert.equal(top.address, "B");
  assert.equal(top.name, "X / USDC");
  assert.equal(pickTopPool([]), null);
});

test("ohlcvToDaily turns newest-first OHLCV into oldest-first daily closes", () => {
  const d0 = Date.UTC(2026, 10, 1) / 1000;
  const out = ohlcvToDaily([
    [d0 + 86400, 1, 1, 1, 0.004, 10],
    [d0, 1, 1, 1, 0.002, 10],
    ["junk"],
  ]);
  assert.deepEqual(out, [
    { t: d0 * 1000, price: 0.002 },
    { t: (d0 + 86400) * 1000, price: 0.004 },
  ]);
});

test("looksLikeDollar spots stablecoins and rejects volatile tokens", () => {
  assert.equal(looksLikeDollar(series(Array(30).fill(1.0005))), true);
  assert.equal(looksLikeDollar(series(Array.from({ length: 30 }, (_, i) => 1 + i / 10))), false);
  assert.equal(looksLikeDollar(series([1, 1, 1])), false, "too little history");
});
