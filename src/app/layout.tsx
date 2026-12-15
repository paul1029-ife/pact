import Script from "next/script";
import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import "./globals.css";
import { Providers } from "@/components/wallet-provider";
import { siteOrigin } from "@/lib/insights/format";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: { default: "Pact — payout risk analytics for Solana freelancers", template: "%s · Pact" },
  description:
    "What would each Solana payout token really have paid by release day? Payout risk analytics from a year of CoinGecko data, plus milestone escrow on Solana.",
};
export const viewport: Viewport = {
  colorScheme: "dark light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body>
        <Script
          id="pact-theme"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('pact:theme');if(t!=='light'&&t!=='dark')t='dark';document.documentElement.dataset.theme=t}catch(e){}`,
          }}
        />
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
