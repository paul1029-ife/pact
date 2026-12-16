import "server-only";
import { PublicKey } from "@solana/web3.js";
import { annualVolatility, horizonStats, pegStats, toDaily, type DailyPrice } from "./analysis";
import { cg, CoinGeckoError } from "./coingecko";
import { looksLikeDollar, ohlcvToDaily, pickTopPool, type PoolRow } from "./onchain";
import type { TokenReport } from "./report";
import { HORIZONS, PAY_TOKENS } from "./tokens";

type OnchainToken = {
  data?: {
    attributes?: {
      name?: string;
      symbol?: string;
      image_url?: string | null;
      coingecko_coin_id?: string | null;
      price_usd?: string | null;
      total_reserve_in_usd?: string | null;
      volume_usd?: { h24?: string | null };
    };
  };
};
type Chart = { prices: [number, number][] };
type Ohlcv = { data?: { attributes?: { ohlcv_list?: unknown[] } } };

const num = (v: unknown) => {
  const n = Number(v);
  return v != null && Number.isFinite(n) ? n : null;
};

export interface MintReport extends TokenReport {
  source: { type: "coin" | "pool"; label: string; url: string };
}

export class MintError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** One year of daily USD closes for a CoinGecko coin (shares the report's cache). */
export async function coinSeries(id: string): Promise<DailyPrice[]> {
  const chart = await cg<Chart>(`/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=365&interval=daily`, 21_600);
  return toDaily(chart.prices ?? []);
}

/**
 * Payout-risk statistics for any Solana mint. Uses the CoinGecko coin's
 * aggregated history when one exists; otherwise the deepest Solana pool's
 * daily closes from CoinGecko's on-chain OHLCV (the long tail).
 */
export async function analyseMint(mint: string): Promise<MintReport> {
  try {
    new PublicKey(mint);
  } catch {
    throw new MintError(400, "That isn't a valid Solana mint address.");
  }
  const info = await cg<OnchainToken>(`/onchain/networks/solana/tokens/${mint}`, 600).catch((e: unknown) => {
    if (e instanceof CoinGeckoError && e.status === 404)
      throw new MintError(404, "CoinGecko has no Solana market data for this mint.");
    throw e;
  });
  const a = info.data?.attributes ?? {};
  const known = PAY_TOKENS.find((t) => t.mint === mint);
  const coinId = known?.id ?? a.coingecko_coin_id ?? null;

  let series: DailyPrice[] = [];
  let source: MintReport["source"];
  if (coinId) {
    series = await coinSeries(coinId);
    source = {
      type: "coin",
      label: "CoinGecko price history across markets",
      url: `https://www.coingecko.com/en/coins/${coinId}?utm_source=pact&utm_medium=referral`,
    };
  } else {
    const pools = await cg<{ data?: PoolRow[] }>(`/onchain/networks/solana/tokens/${mint}/pools?page=1`, 3_600);
    const top = pickTopPool(pools.data ?? []);
    if (!top) throw new MintError(404, "No Solana pool with price history was found for this mint.");
    const ohlcv = await cg<Ohlcv>(
      `/onchain/networks/solana/pools/${top.address}/ohlcv/day?aggregate=1&limit=365&currency=usd&token=${mint}`,
      21_600,
    );
    series = ohlcvToDaily(ohlcv.data?.attributes?.ohlcv_list ?? []);
    source = {
      type: "pool",
      label: `Daily closes from its deepest Solana pool, ${top.name}`,
      url: `https://www.geckoterminal.com/solana/pools/${top.address}?utm_source=pact&utm_medium=referral`,
    };
  }
  if (series.length < 8) throw new MintError(422, "This token has less than a week of price history.");

  const stable = known ? known.kind === "stable" : looksLikeDollar(series);
  return {
    id: coinId ?? mint,
    symbol: (a.symbol ?? known?.symbol ?? "TOKEN").slice(0, 12),
    name: (a.name ?? known?.name ?? "Unknown token").slice(0, 60),
    kind: stable ? "stable" : "volatile",
    mint,
    image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
    price: num(a.price_usd) ?? series.at(-1)!.price,
    change24h: null,
    marketCap: null,
    volatility: annualVolatility(series),
    horizons: Object.fromEntries(HORIZONS.map((d) => [d, horizonStats(series, d)])),
    peg: stable ? pegStats(series) : null,
    history: { from: series[0].t, to: series.at(-1)!.t, days: series.length },
    onchain: { liquidityUsd: num(a.total_reserve_in_usd), volume24hUsd: num(a.volume_usd?.h24) },
    error: null,
    source,
  };
}

/**
 * Values an escrowed token then and now. `pricedAs` lets a Devnet test mint be
 * valued as a real coin for illustration; the response says so.
 */
export async function escrowValue(mint: string, fundedAt: number | null) {
  const known = PAY_TOKENS.find((t) => t.mint === mint);
  const configuredMint = process.env.NEXT_PUBLIC_TOKEN_MINT;
  const pricedAs = process.env.PAYOUT_RISK_PRICED_AS;
  const proxy = !known && mint === configuredMint && pricedAs ? PAY_TOKENS.find((t) => t.id === pricedAs) : undefined;
  const coin = known ?? proxy;
  if (!coin) throw new MintError(404, "This token has no market price to value it with.");
  const series = await coinSeries(coin.id);
  if (!series.length) throw new MintError(503, "Price history is unavailable right now.");
  const now = series.at(-1)!;
  const at = fundedAt ? [...series].reverse().find((p) => p.t <= fundedAt * 1000) ?? series[0] : null;
  return {
    coin: { id: coin.id, symbol: coin.symbol, name: coin.name },
    illustrative: !!proxy,
    priceNow: now.price,
    priceAtFunding: at?.price ?? null,
    fundingDay: at?.t ?? null,
    horizons: Object.fromEntries(
      HORIZONS.map((d) => {
        const h = horizonStats(series, d);
        return [d, h && { p5: h.p5, median: h.median, p95: h.p95, lossOver5: h.lossOver5 }];
      }),
    ),
  };
}
