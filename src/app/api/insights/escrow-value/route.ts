import { NextResponse } from "next/server";
import { escrowValue, MintError } from "@/lib/insights/token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What an escrowed token was worth at funding, now, and its payout risk. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const mint = q.get("mint")?.trim() ?? "";
  const fundedAt = Number(q.get("fundedAt"));
  try {
    return NextResponse.json(await escrowValue(mint, Number.isFinite(fundedAt) && fundedAt > 0 ? fundedAt : null), {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" },
    });
  } catch (e) {
    if (e instanceof MintError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "Price data is unavailable right now." }, { status: 503 });
  }
}
