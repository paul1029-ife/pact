import Landing, { type Snapshot } from "@/components/landing";
import { buildPayoutReport } from "@/lib/insights/report";
import { headline, rowsFor } from "@/lib/insights/format";

export const dynamic = "force-dynamic";

const SNAPSHOT_DAYS = 30;
const SNAPSHOT_TOKENS = ["USDC", "PYUSD", "SOL", "JUP", "BONK"];

/** Home: leads with a live Payout Risk snapshot from CoinGecko data. */
export default async function Page() {
  const report = await buildPayoutReport().catch(() => null);
  let snapshot: Snapshot | null = null;
  if (report) {
    const all = rowsFor(report.tokens, SNAPSHOT_DAYS);
    const hl = headline(all, SNAPSHOT_DAYS);
    const rows = all
      .filter((r) => SNAPSHOT_TOKENS.includes(r.token.symbol))
      .map(({ token, h }) => ({
        symbol: token.symbol,
        image: token.image,
        p5: h.p5,
        median: h.median,
        p95: h.p95,
        lossOver5: h.lossOver5,
      }));
    if (hl && rows.length)
      snapshot = { days: SNAPSHOT_DAYS, title: hl.title, body: hl.body, rows };
  }
  return <Landing snapshot={snapshot} />;
}
