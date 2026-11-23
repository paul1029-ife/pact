import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionWallet, tokenHash } from "@/lib/server/auth";
import { database } from "@/lib/server/db";
import { ApiError, apiError, requireSameOrigin } from "@/lib/server/http";

export const runtime = "nodejs";
export async function GET() {
  try {
    return NextResponse.json(
      { wallet: await sessionWallet() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 401)
      return NextResponse.json(
        { wallet: null },
        { headers: { "Cache-Control": "no-store" } },
      );
    return apiError(error);
  }
}
export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request);
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (token)
      await database().session.deleteMany({
        where: { tokenHash: tokenHash(token) },
      });
    jar.delete(SESSION_COOKIE);
    return NextResponse.json({ signedOut: true });
  } catch (error) {
    return apiError(error);
  }
}
