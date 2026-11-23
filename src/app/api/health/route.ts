import { NextResponse } from "next/server";

export async function GET() {
  const configuration = {
    database: Boolean(process.env.DATABASE_URL),
    applicationOrigin:
      Boolean(process.env.APP_URL) || process.env.NODE_ENV !== "production",
    program: Boolean(process.env.NEXT_PUBLIC_ESCROW_PROGRAM_ID),
    tokenMint: Boolean(process.env.NEXT_PUBLIC_TOKEN_MINT),
  };
  return NextResponse.json(
    {
      network: "devnet",
      configured: Object.values(configuration).every(Boolean),
      configuration,
      note: "Configuration check only; this endpoint does not verify RPC, deployment, or database connectivity.",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
