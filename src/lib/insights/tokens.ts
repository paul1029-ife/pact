/**
 * Tokens a Solana freelancer might realistically be paid in.
 * `id` is the CoinGecko coin id; `mint` is the Solana mainnet mint, taken from
 * CoinGecko's `/coins/{id}` `platforms.solana` (native SOL uses wrapped SOL).
 */
export interface PayToken {
  id: string;
  symbol: string;
  name: string;
  kind: "stable" | "volatile";
  mint: string;
  /** SPL Token-2022 mints are read from a different program on-chain. */
  token2022?: boolean;
}

export const PAY_TOKENS: PayToken[] = [
  { id: "usd-coin", symbol: "USDC", name: "USD Coin", kind: "stable", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
  { id: "tether", symbol: "USDT", name: "Tether", kind: "stable", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" },
  { id: "paypal-usd", symbol: "PYUSD", name: "PayPal USD", kind: "stable", mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", token2022: true },
  { id: "global-dollar", symbol: "USDG", name: "Global Dollar", kind: "stable", mint: "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH", token2022: true },
  { id: "solana", symbol: "SOL", name: "Solana", kind: "volatile", mint: "So11111111111111111111111111111111111111112" },
  { id: "jito-staked-sol", symbol: "JitoSOL", name: "Jito Staked SOL", kind: "volatile", mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn" },
  { id: "jupiter-exchange-solana", symbol: "JUP", name: "Jupiter", kind: "volatile", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
  { id: "bonk", symbol: "BONK", name: "Bonk", kind: "volatile", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
];

/** Project lengths the report precomputes (days between funding and release). */
export const HORIZONS = [7, 14, 30, 60, 90] as const;
export type Horizon = (typeof HORIZONS)[number];
