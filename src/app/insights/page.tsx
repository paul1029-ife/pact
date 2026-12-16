import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/workspace-shell";
import { PayoutRisk } from "@/components/insights/payout-risk";
import { ErrorState } from "@/components/ui";
import { buildPayoutReport, type PayoutReport } from "@/lib/insights/report";
import { HORIZONS } from "@/lib/insights/tokens";

export const dynamic = "force-dynamic";
const DESCRIPTION =
  "What would a Solana freelancer really have been paid? A year of CoinGecko data on USDC, USDT, PYUSD, USDG, SOL, JitoSOL, JUP and BONK across 7–90 day projects.";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}): Promise<Metadata> {
  const { days } = await searchParams;
  const d = HORIZONS.find((h) => String(h) === days) ?? 30;
  const image = { url: `/api/insights/og?days=${d}`, width: 1200, height: 630, alt: `Payout risk for ${d}-day projects` };
  return {
    title: "Payout risk",
    description: DESCRIPTION,
    openGraph: { title: "Pact Payout Risk", description: DESCRIPTION, images: [image], type: "website" },
    twitter: { card: "summary_large_image", title: "Pact Payout Risk", description: DESCRIPTION, images: [image.url] },
  };
}

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; amount?: string; wallet?: string; mint?: string }>;
}) {
  const { days, amount, wallet, mint } = await searchParams;
  const initialMints = (mint ?? "").split(",").map((m) => m.trim()).filter((m) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(m)).slice(0, 5);
  const initialDays = HORIZONS.find((h) => String(h) === days) ?? 30;
  const initialAmount = Math.min(1_000_000, Math.max(1, Number(amount) || 3000));
  let report: PayoutReport | null = null;
  try {
    report = await buildPayoutReport();
  } catch {
    report = null;
  }
  return (
    <WorkspaceShell>
      {report && report.tokens.some((t) => !t.error) ? (
        <PayoutRisk
          report={report}
          initialDays={initialDays}
          initialAmount={initialAmount}
          initialWallet={wallet?.slice(0, 64)}
          initialMints={initialMints}
        />
      ) : (
        <section className="card">
          <ErrorState
            title="Market data is unavailable"
            message="CoinGecko couldn't be reached or the rate limit was hit. Refresh in a minute."
          />
        </section>
      )}
    </WorkspaceShell>
  );
}
