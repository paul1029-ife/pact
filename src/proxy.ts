import { NextResponse, type NextRequest } from "next/server";
import { getAuth, isNeonAuthConfigured } from "@/lib/auth/server";

/**
 * Neon Auth route protection. Only the account area needs an account;
 * the rest of Pact is wallet-first and stays public.
 */
export async function proxy(request: NextRequest) {
  if (!isNeonAuthConfigured())
    return NextResponse.redirect(new URL("/auth/sign-in", request.url));
  return getAuth().middleware({ loginUrl: "/auth/sign-in" })(request);
}

export const config = { matcher: ["/account", "/account/:path*"] };
