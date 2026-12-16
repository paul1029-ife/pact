import { NextResponse } from "next/server";
import { analyseMint, MintError } from "@/lib/insights/token";
import { coingeckoTier } from "@/lib/insights/coingecko";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Payout-risk statistics for any Solana mint (the long tail). */
export async function GET(request: Request) {
  const mint = new URL(request.url).searchParams.get("mint")?.trim() ?? "";
  if (coingeckoTier() === "keyless")
    return NextResponse.json({ error: "Analysing any token needs a CoinGecko API key." }, { status: 503 });
  try {
    return NextResponse.json(await analyseMint(mint), {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
    });
  } catch (e) {
    if (e instanceof MintError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "CoinGecko couldn't be reached. Try again in a minute." }, { status: 503 });
  }
}
