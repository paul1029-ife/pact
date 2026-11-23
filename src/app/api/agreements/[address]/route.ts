import { NextResponse } from "next/server";
import { sessionWallet } from "@/lib/server/auth";
import { reconcileAgreement } from "@/lib/server/agreements";
import { apiError } from "@/lib/server/http";

export const runtime = "nodejs";
export async function GET(
  _request: Request,
  context: { params: Promise<{ address: string }> },
) {
  try {
    const wallet = await sessionWallet();
    const { address } = await context.params;
    return NextResponse.json(await reconcileAgreement(address, wallet), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return apiError(error);
  }
}
