import { NextResponse } from "next/server";
import { buildPayoutReport } from "@/lib/insights/report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public JSON of the Payout Risk report, for embeds and anyone checking the numbers. */
export async function GET() {
  try {
    const report = await buildPayoutReport();
    return NextResponse.json(
      { ...report, attribution: "Data provided by CoinGecko (https://www.coingecko.com)" },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
    );
  } catch {
    return NextResponse.json({ error: "Market data is unavailable right now." }, { status: 503 });
  }
}
