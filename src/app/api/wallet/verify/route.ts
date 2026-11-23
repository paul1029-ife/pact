import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  CHALLENGE_COOKIE,
  SESSION_COOKIE,
  SESSION_SECONDS,
  randomToken,
  secureCookie,
  tokenHash,
  verifyWalletSignature,
} from "@/lib/server/auth";
import { database } from "@/lib/server/db";
import {
  ApiError,
  apiError,
  readJson,
  requireSameOrigin,
} from "@/lib/server/http";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const { nonce, signature } = z
      .object({
        nonce: z.string().regex(/^[a-f0-9]{64}$/),
        signature: z.string().max(100),
      })
      .strict()
      .parse(await readJson(request));
    const jar = await cookies();
    if (jar.get(CHALLENGE_COOKIE)?.value !== nonce)
      throw new ApiError(
        401,
        "CHALLENGE_MISMATCH",
        "Request a fresh sign-in message in this browser.",
      );
    const db = database();
    const challenge = await db.authChallenge.findUnique({ where: { nonce } });
    if (
      !challenge ||
      challenge.expiresAt <= new Date() ||
      !verifyWalletSignature(challenge.wallet, challenge.message, signature)
    )
      throw new ApiError(
        401,
        "INVALID_SIGNATURE",
        "The wallet signature is invalid or expired.",
      );
    const token = randomToken();
    await db.$transaction(async (tx) => {
      // Exactly one concurrent verification can consume this nonce.
      const consumed = await tx.authChallenge.deleteMany({
        where: { nonce, expiresAt: { gt: new Date() } },
      });
      if (consumed.count !== 1)
        throw new ApiError(
          401,
          "CHALLENGE_USED",
          "This sign-in message has already been used.",
        );
      const previousToken = jar.get(SESSION_COOKIE)?.value;
      if (previousToken)
        await tx.session.deleteMany({
          where: { tokenHash: tokenHash(previousToken) },
        });
      await tx.session.create({
        data: {
          tokenHash: tokenHash(token),
          wallet: challenge.wallet,
          expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000),
        },
      });
    });
    jar.delete(CHALLENGE_COOKIE);
    jar.set(SESSION_COOKIE, token, {
      ...secureCookie,
      maxAge: SESSION_SECONDS,
    });
    return NextResponse.json(
      { wallet: challenge.wallet },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
