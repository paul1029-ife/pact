import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { buildPayoutReport } from "@/lib/insights/report";
import { headline, pct, rowsFor } from "@/lib/insights/format";
import { HORIZONS } from "@/lib/insights/tokens";
import { og, palette } from "@/styles/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Fonts are read once per server instance (Satori needs woff/ttf, not woff2).
const FONTS = join(process.cwd(), "src/assets/fonts");
const display = readFile(join(FONTS, "bricolage-grotesque-latin-600-normal.woff"));
const mono = readFile(join(FONTS, "dm-mono-latin-500-normal.woff"));

const C = palette;

/** 1200×630 share card with the live headline and a mini range chart. */
export async function GET(request: Request) {
  const daysParam = Number(new URL(request.url).searchParams.get("days"));
  const days = HORIZONS.find((h) => h === daysParam) ?? 30;
  const report = await buildPayoutReport();
  const rows = rowsFor(report.tokens, days);
  const hl = headline(rows, days);
  const pick = ["USDC", "SOL", "JUP", "BONK"]
    .map((s) => rows.find((r) => r.token.symbol === s))
    .filter((r): r is (typeof rows)[number] => !!r);
  const lo = Math.min(0, ...pick.map((r) => r.h.p5));
  const hi = Math.max(0, ...pick.map((r) => r.h.p95));
  const at = (v: number) => ((v - lo) / (hi - lo || 1)) * 100;

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          padding: `${og.padY}px ${og.padX}px`,
          background: `radial-gradient(circle at 85% 10%, ${C.glow}, transparent 55%), ${C.bg}`,
          color: C.text,
          fontFamily: "Bricolage",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30 }}>
          <svg width={og.mark} height={og.mark} viewBox="5 4 22 24">
            <defs>
              <linearGradient id="g" x1="5" y1="4" x2="27" y2="28" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor={C.violet} />
                <stop offset="1" stopColor={C.teal} />
              </linearGradient>
            </defs>
            <path d="M5 9.5C5 6.46 7.46 4 10.5 4h5v7h-5a2 2 0 0 0-2 2v10H5V9.5Z" fill="url(#g)" />
            <path d="M27 22.5a5.5 5.5 0 0 1-5.5 5.5h-5v-7h5a2 2 0 0 0 2-2V9H27v13.5Z" fill="url(#g)" />
            <rect x="12" y="13" width="8" height="6" rx="1" fill={C.text} />
          </svg>
          <span>Pact Payout Risk</span>
          <span style={{ marginLeft: "auto", fontSize: 22, color: C.subtle }}>{days}-day projects · last 12 months</span>
        </div>
        <div style={{ display: "flex", fontSize: 54, lineHeight: 1.12, marginTop: 34, letterSpacing: -1 }}>
          {hl?.title ?? "What would your Solana payout really be worth?"}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: "auto" }}>
          {pick.map(({ token, h }) => (
            <div key={token.symbol} style={{ display: "flex", alignItems: "center", gap: 20, fontFamily: "Mono" }}>
              <span style={{ width: 90, fontSize: 24 }}>{token.symbol}</span>
              <div style={{ display: "flex", position: "relative", flex: 1, height: 16, borderRadius: 8, background: C.panel }}>
                <div style={{ position: "absolute", left: `${at(0)}%`, top: -6, bottom: -6, width: 2, background: C.line }} />
                <div
                  style={{
                    position: "absolute",
                    left: `${at(h.p5)}%`,
                    width: `${Math.max(0.6, at(h.p95) - at(h.p5))}%`,
                    top: 0,
                    bottom: 0,
                    borderRadius: 8,
                    background: h.p5 < -0.1 ? C.danger : h.p5 < -0.02 ? C.warning : C.teal,
                  }}
                />
              </div>
              <span style={{ width: 210, fontSize: 22, color: C.muted, justifyContent: "flex-end", display: "flex" }}>
                worst 1/20 {pct(h.p5, Math.abs(h.p5) < 0.01 ? 1 : 0)}
              </span>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: 30, fontSize: 20, color: C.subtle }}>
          Data provided by CoinGecko · Solana payout tokens · pact
        </div>
      </div>
    ),
    {
      width: og.width,
      height: og.height,
      fonts: [
        { name: "Bricolage", data: await display, weight: 600, style: "normal" },
        { name: "Mono", data: await mono, weight: 500, style: "normal" },
      ],
    },
  );
  image.headers.set("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  return image;
}
