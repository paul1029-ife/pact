import { NextResponse } from "next/server";
import { Connection, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { PAY_TOKENS } from "@/lib/insights/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SOL_MINT = "So11111111111111111111111111111111111111112";

/**
 * Read-only: balances of the Payout Risk tokens held by a Solana **mainnet**
 * wallet. Nothing is signed or stored. Prices and risk are applied client-side
 * from the CoinGecko report so both views use the same numbers.
 */
export async function GET(request: Request) {
  const address = new URL(request.url).searchParams.get("address")?.trim() ?? "";
  let owner: PublicKey;
  try {
    owner = new PublicKey(address);
  } catch {
    return NextResponse.json({ error: "Enter a valid Solana wallet address." }, { status: 400 });
  }
  const rpc = new Connection(process.env.SOLANA_MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com", "confirmed");
  try {
    const [lamports, classic, t22] = await Promise.all([
      rpc.getBalance(owner),
      rpc.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }),
      rpc.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID }),
    ]);
    const amounts = new Map<string, number>([[SOL_MINT, lamports / 1e9]]);
    for (const acc of [...classic.value, ...t22.value]) {
      const info = acc.account.data.parsed?.info;
      const mint: string | undefined = info?.mint;
      const ui = Number(info?.tokenAmount?.uiAmountString ?? 0);
      if (mint && Number.isFinite(ui) && ui > 0) amounts.set(mint, (amounts.get(mint) ?? 0) + ui);
    }
    const holdings = PAY_TOKENS.filter((t) => (amounts.get(t.mint) ?? 0) > 0).map((t) => ({
      id: t.id,
      symbol: t.symbol,
      amount: amounts.get(t.mint)!,
    }));
    return NextResponse.json(
      { address: owner.toBase58(), network: "mainnet-beta", holdings },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Couldn't read this wallet from Solana mainnet. Try again in a moment." },
      { status: 502 },
    );
  }
}
