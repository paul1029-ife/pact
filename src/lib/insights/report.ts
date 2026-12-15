import "server-only";
import { annualVolatility, horizonStats, pegStats, toDaily, type HorizonStats, type PegStats } from "./analysis";
import { cg, CoinGeckoError, coingeckoTier, mapLimit } from "./coingecko";
import { HORIZONS, PAY_TOKENS, type PayToken } from "./tokens";

export interface TokenReport extends PayToken {
  image: string | null;
  price: number | null;
  change24h: number | null;
  marketCap: number | null;
  volatility: number | null;
  /** Keyed by horizon in days. */
  horizons: Record<number, HorizonStats | null>;
  peg: PegStats | null;
  history: { from: number; to: number; days: number } | null;
  /** Solana DEX data for this mint, from CoinGecko's on-chain (GeckoTerminal) endpoints. */
  onchain: { liquidityUsd: number | null; volume24hUsd: number | null } | null;
  error: string | null;
}

export interface PayoutReport {
  generatedAt: string;
  tier: ReturnType<typeof coingeckoTier>;
  horizons: number[];
  tokens: TokenReport[];
  onchainNote: string | null;
}

type Market = {
  id: string;
  image: string;
  current_price: number | null;
  price_change_percentage_24h: number | null;
  market_cap: number | null;
};
type Chart = { prices: [number, number][] };
type OnchainTokens = {
  data?: { attributes?: { address?: string; total_reserve_in_usd?: string | null; volume_usd?: { h24?: string | null } } }[];
};

const num = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

/** One year of CoinGecko daily prices per token → payout-risk statistics. */
export async function buildPayoutReport(): Promise<PayoutReport> {
  const tier = coingeckoTier();
  const ids = PAY_TOKENS.map((t) => t.id).join(",");

  const [markets, onchain] = await Promise.all([
    cg<Market[]>(`/coins/markets?vs_currency=usd&ids=${ids}&per_page=50`, 300).catch(() => [] as Market[]),
    tier === "keyless"
      ? Promise.resolve<OnchainTokens | Error>(new Error("keyless"))
      : cg<OnchainTokens>(
          `/onchain/networks/solana/tokens/multi/${PAY_TOKENS.map((t) => t.mint).join(",")}`,
          600,
        ).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e)))),
  ]);

  const onchainByMint = new Map<string, { liquidityUsd: number | null; volume24hUsd: number | null }>();
  if (!(onchain instanceof Error))
    for (const row of onchain.data ?? []) {
      const a = row.attributes;
      if (a?.address)
        onchainByMint.set(a.address, {
          liquidityUsd: num(a.total_reserve_in_usd),
          volume24hUsd: num(a.volume_usd?.h24),
        });
    }

  // Keyless access is easily rate-limited, so fetch history one at a time there.
  const tokens = await mapLimit(PAY_TOKENS, tier === "keyless" ? 1 : 4, async (token): Promise<TokenReport> => {
    const m = markets.find((x) => x.id === token.id);
    const base: TokenReport = {
      ...token,
      image: m?.image ?? null,
      price: m?.current_price ?? null,
      change24h: m?.price_change_percentage_24h ?? null,
      marketCap: m?.market_cap ?? null,
      volatility: null,
      horizons: {},
      peg: null,
      history: null,
      onchain: onchainByMint.get(token.mint) ?? null,
      error: null,
    };
    try {
      const chart = await cg<Chart>(`/coins/${token.id}/market_chart?vs_currency=usd&days=365&interval=daily`, 21_600);
      const series = toDaily(chart.prices ?? []);
      if (series.length < 30) throw new Error("Not enough price history yet.");
      return {
        ...base,
        volatility: annualVolatility(series),
        horizons: Object.fromEntries(HORIZONS.map((d) => [d, horizonStats(series, d)])),
        peg: token.kind === "stable" ? pegStats(series) : null,
        history: { from: series[0].t, to: series.at(-1)!.t, days: series.length },
      };
    } catch (e) {
      return { ...base, error: e instanceof CoinGeckoError || e instanceof Error ? e.message : "Unavailable" };
    }
  });

  return {
    generatedAt: new Date().toISOString(),
    tier,
    horizons: [...HORIZONS],
    tokens,
    onchainNote:
      tier === "keyless"
        ? "Solana DEX liquidity needs a CoinGecko API key."
        : onchain instanceof Error
          ? `Solana DEX liquidity is unavailable right now (${onchain.message}).`
          : null,
  };
}
