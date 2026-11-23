import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";

/**
 * Neon Auth (Managed Better Auth): optional email accounts.
 *
 * Pact's authority for agreements and funds stays the Solana wallet
 * (signed challenge → /api/wallet/*). A Neon Auth account is a convenience
 * layer that a user can link to one or more wallets they've proven they own.
 *
 * Created lazily so the rest of the app builds and runs without Neon Auth
 * configured (e.g. Devnet-only setups).
 */
let instance: ReturnType<typeof createNeonAuth> | undefined;

export function isNeonAuthConfigured() {
  return (
    !!process.env.NEON_AUTH_BASE_URL &&
    (process.env.NEON_AUTH_COOKIE_SECRET?.length ?? 0) >= 32
  );
}

export function getAuth() {
  if (!isNeonAuthConfigured())
    throw new Error(
      "Neon Auth isn't configured: set NEON_AUTH_BASE_URL and a 32+ character NEON_AUTH_COOKIE_SECRET.",
    );
  return (instance ??= createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL!,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
  }));
}

/** The signed-in Neon Auth user, or null. Never throws for "signed out". */
export async function currentUser() {
  if (!isNeonAuthConfigured()) return null;
  const { data: session } = await getAuth().getSession();
  return session?.user ?? null;
}
