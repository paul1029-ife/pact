import "server-only";

/**
 * Minimal server-side CoinGecko API client.
 *
 * - Key comes from COINGECKO_API_KEY (never sent to the browser).
 *   COINGECKO_API_TIER=pro uses pro-api.coingecko.com (Analyst/Lite/Pro keys);
 *   anything else uses the Demo host. With no key, the public keyless API is
 *   used: it works for coin data but is heavily rate-limited and has no
 *   on-chain endpoints.
 * - Responses use Next's data cache (`next.revalidate`), and the last good
 *   response is also kept in memory so a 429 serves slightly stale data
 *   instead of failing the page.
 */
const key = () => process.env.COINGECKO_API_KEY?.trim() || "";
export const coingeckoTier = (): "pro" | "demo" | "keyless" =>
  !key() ? "keyless" : process.env.COINGECKO_API_TIER === "pro" ? "pro" : "demo";

function base() {
  return coingeckoTier() === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
}
function headers(): HeadersInit {
  const tier = coingeckoTier();
  const h: Record<string, string> = { accept: "application/json" };
  if (tier === "pro") h["x-cg-pro-api-key"] = key();
  if (tier === "demo") h["x-cg-demo-api-key"] = key();
  return h;
}

export class CoinGeckoError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "CoinGeckoError";
  }
}

const lastGood = new Map<string, unknown>();

export async function cg<T>(path: string, revalidate: number): Promise<T> {
  let attempt = 0;
  for (;;) {
    const res = await fetch(`${base()}${path}`, { headers: headers(), next: { revalidate } }).catch(
      (e: unknown) => {
        throw new CoinGeckoError(0, e instanceof Error ? e.message : "Network error");
      },
    );
    if (res.ok) {
      const data = (await res.json()) as T;
      lastGood.set(path, data);
      return data;
    }
    // One short retry on rate limiting, then fall back to the last good copy.
    if (res.status === 429 && attempt++ < 1) {
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }
    if (lastGood.has(path)) return lastGood.get(path) as T;
    const body = await res.text().catch(() => "");
    const message =
      res.status === 429
        ? "CoinGecko rate limit reached. Add a CoinGecko API key or try again in a minute."
        : res.status === 401 || res.status === 403
          ? "This CoinGecko endpoint needs an API key (COINGECKO_API_KEY)."
          : `CoinGecko returned HTTP ${res.status}.`;
    console.warn(`[coingecko] ${res.status} ${path} ${body.slice(0, 160)}`);
    throw new CoinGeckoError(res.status, message);
  }
}

/** Runs async jobs with limited concurrency (keyless access is easily rate-limited). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}
