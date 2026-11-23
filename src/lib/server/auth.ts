import { createHash, createPublicKey, randomBytes, verify } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { cookies } from "next/headers";
import { database } from "./db";
import { ApiError } from "./http";

export const SESSION_COOKIE = "pact_session";
export const CHALLENGE_COOKIE = "pact_challenge";
export const SESSION_SECONDS = 24 * 60 * 60;
export const secureCookie = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
export const randomToken = () => randomBytes(32).toString("hex");
export const tokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export function verifyWalletSignature(
  wallet: string,
  message: string,
  signature: string,
): boolean {
  try {
    if (!/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false;
    const bytes = Buffer.from(signature, "base64");
    if (bytes.length !== 64) return false;
    const key = createPublicKey({
      key: Buffer.concat([
        Buffer.from("302a300506032b6570032100", "hex"),
        new PublicKey(wallet).toBuffer(),
      ]),
      format: "der",
      type: "spki",
    });
    return verify(null, Buffer.from(message, "utf8"), key, bytes);
  } catch {
    return false;
  }
}

export async function sessionWallet(): Promise<string> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token))
    throw new ApiError(
      401,
      "SIGN_IN_REQUIRED",
      "Sign a wallet message to access your agreements.",
    );
  const session = await database().session.findUnique({
    where: { tokenHash: tokenHash(token) },
  });
  if (!session || session.expiresAt <= new Date())
    throw new ApiError(
      401,
      "SESSION_EXPIRED",
      "Your session has expired. Please sign in again.",
    );
  return session.wallet;
}

export function requireParty(
  wallet: string,
  agreement: { client: string; freelancer: string },
): void {
  if (wallet !== agreement.client && wallet !== agreement.freelancer)
    throw new ApiError(
      403,
      "NOT_A_PARTY",
      "Only this agreement’s client and freelancer can access its metadata.",
    );
}
