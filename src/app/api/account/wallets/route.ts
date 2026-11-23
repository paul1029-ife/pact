import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, isNeonAuthConfigured } from "@/lib/auth/server";
import { sessionWallet } from "@/lib/server/auth";
import { database } from "@/lib/server/db";
import { ApiError, apiError, readJson, requireSameOrigin } from "@/lib/server/http";
import { walletAddressSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { headers: { "Cache-Control": "no-store" } };

async function requireUser() {
  if (!isNeonAuthConfigured())
    throw new ApiError(503, "AUTH_NOT_CONFIGURED", "Accounts aren't enabled on this deployment.");
  const user = await currentUser();
  if (!user) throw new ApiError(401, "ACCOUNT_SIGN_IN_REQUIRED", "Sign in to your Pact account first.");
  return user;
}

/** Wallets linked to the signed-in account. */
export async function GET() {
  try {
    const user = await requireUser();
    const wallets = await database().accountWallet.findMany({
      where: { userId: user.id },
      orderBy: { linkedAt: "asc" },
      select: { wallet: true, linkedAt: true },
    });
    return NextResponse.json({ user: { id: user.id, email: user.email }, wallets }, noStore);
  } catch (error) {
    return apiError(error);
  }
}

/**
 * Link the wallet from the current signed wallet session. Requires BOTH a
 * Neon Auth session and Pact's wallet-signature session for that wallet, so
 * an account can only claim wallets its user controls.
 */
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser();
    const wallet = await sessionWallet();
    const db = database();
    const existing = await db.accountWallet.findUnique({ where: { wallet } });
    if (existing && existing.userId !== user.id)
      throw new ApiError(409, "WALLET_LINKED_ELSEWHERE", "This wallet is already linked to another account.");
    const linked = await db.accountWallet.upsert({
      where: { wallet },
      create: { wallet, userId: user.id },
      update: {},
      select: { wallet: true, linkedAt: true },
    });
    return NextResponse.json(linked, { status: existing ? 200 : 201, ...noStore });
  } catch (error) {
    return apiError(error);
  }
}

/** Unlink one of the account's wallets. */
export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser();
    const { wallet } = z.object({ wallet: walletAddressSchema }).strict().parse(await readJson(request));
    const { count } = await database().accountWallet.deleteMany({ where: { wallet, userId: user.id } });
    if (!count) throw new ApiError(404, "WALLET_NOT_LINKED", "That wallet isn't linked to your account.");
    return NextResponse.json({ unlinked: wallet }, noStore);
  } catch (error) {
    return apiError(error);
  }
}
