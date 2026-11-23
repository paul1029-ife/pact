import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { walletAddressSchema } from "@/lib/validation";
import { CHALLENGE_COOKIE, randomToken, secureCookie } from "@/lib/server/auth";
import { database } from "@/lib/server/db";
import {
  apiError,
  appOrigin,
  readJson,
  requireSameOrigin,
} from "@/lib/server/http";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const { wallet } = z
      .object({ wallet: walletAddressSchema })
      .strict()
      .parse(await readJson(request));
    const nonce = randomToken();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    const message = `${appOrigin(request)} wants you to sign in to Pact.\n\nWallet: ${wallet}\nNetwork: Solana Devnet\nNonce: ${nonce}\nExpires: ${expiresAt.toISOString()}\n\nThis signature creates a session. It does not authorize a payment or grant access to your funds.`;
    const db = database();
    const previous = (await cookies()).get(CHALLENGE_COOKIE)?.value;
    if (previous)
      await db.authChallenge.deleteMany({ where: { nonce: previous } });
    await db.authChallenge.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    await db.authChallenge.create({
      data: { nonce, wallet, message, expiresAt },
    });
    (await cookies()).set(CHALLENGE_COOKIE, nonce, {
      ...secureCookie,
      maxAge: 300,
    });
    return NextResponse.json(
      { nonce, message, expiresAt: expiresAt.toISOString() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
