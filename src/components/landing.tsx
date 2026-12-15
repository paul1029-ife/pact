"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Database,
  LockKeyhole,
  Plus,
  Timer,
  TrendingDown,
  Wallet,
} from "lucide-react";
import { Amount, Badge, ButtonLink, Logo, NumberTicker } from "./ui";
import { ThemeToggle } from "./theme-toggle";
import { pct, tone } from "@/lib/insights/format";

const MILESTONES = [
  { title: "Discovery and direction", amount: 1500 },
  { title: "Visual identity", amount: 1500 },
  { title: "Guidelines and handoff", amount: 1500 },
];
const TOTAL = MILESTONES.reduce((n, m) => n + m.amount, 0);

const STEPS = [
  {
    title: "Check the payout risk",
    text: "See how each Solana payout token held its dollar value over real project lengths, from a year of CoinGecko data.",
  },
  {
    title: "Agree and fund once",
    text: "Set the scope, milestones and payout token. The client deposits the full amount into an escrow only the program controls.",
  },
  {
    title: "Release as you go",
    text: "The freelancer submits a milestone. The client reviews it and releases that payment, and only that payment.",
  },
];

const FAQ = [
  {
    q: "Where do the numbers come from?",
    a: "The CoinGecko API: a year of daily USD prices for each token, current market data, and Solana on-chain DEX liquidity. Every funding-to-release window of the past year is simulated; history refreshes every few hours. It describes the past, not a forecast, and it isn’t financial advice.",
  },
  {
    q: "Who holds the money?",
    a: "A Solana program does. Each agreement gets its own token vault whose only authority is the agreement account. Pact’s server stores project text, never keys or funds. This Devnet build is unaudited and not for real money.",
  },
  {
    q: "When does the freelancer get paid?",
    a: "When the client approves a submitted milestone with their wallet. Submitting work doesn’t trigger or guarantee payment, and a milestone can’t be paid twice.",
  },
  {
    q: "What if the project falls apart?",
    a: "Either side can ask for a refund of what’s still in escrow; the other side has to approve it. Released payments stay released. There’s no arbiter yet, so if you disagree the funds stay locked.",
  },
  {
    q: "What do I need?",
    a: "A Solana wallet such as Phantom, Backpack or Solflare, a little Devnet SOL for fees, and the Devnet test token. Pact never asks for your recovery phrase.",
  },
];

export interface Snapshot {
  days: number;
  title: string;
  body: string;
  rows: {
    symbol: string;
    image: string | null;
    p5: number;
    median: number;
    p95: number;
    lossOver5: number;
  }[];
}


/** Live 30-day Payout Risk snapshot for the hero. */
function SnapshotCard({ snapshot }: { snapshot: Snapshot }) {
  const lo = Math.min(0, ...snapshot.rows.map((r) => r.p5));
  const hi = Math.max(0, ...snapshot.rows.map((r) => r.p95));
  const at = (v: number) =>
    `${(((v - lo) / (hi - lo || 1)) * 100).toFixed(2)}%`;
  return (
    <div className="escrow-demo">
      <div className="card card-glass escrow-card">
        <div className="spread">
          <span className="balance-label">
            <TrendingDown size={14} /> {snapshot.days}-day projects, last 12
            months
          </span>
          <Badge tone="success">Live</Badge>
        </div>
        <h2 className="insight-title">{snapshot.title}</h2>
        <ul className="embed-rows">
          {snapshot.rows.map((r) => (
            <li key={r.symbol}>
              <strong className="token-cell">
                {r.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.image} alt="" className="token-logo" />
                )}
                {r.symbol}
              </strong>
              <div
                className={`range-track is-${tone(r.p5)}`}
                role="img"
                aria-label={`${r.symbol}: ${pct(r.p5)} to ${pct(r.p95)}`}
                style={
                  {
                    "--lo": at(r.p5),
                    "--hi": at(r.p95),
                    "--mid": at(r.median),
                    "--zero": at(0),
                  } as React.CSSProperties
                }
              >
                <i className="range-zero" />
                <i className="range-bar" />
                <i className="range-mid" />
              </div>
              <span className="mono">{pct(r.p5)}</span>
            </li>
          ))}
        </ul>
        <div className="spread">
          <span className="tiny subtle">
            Worst 1 in 20 outcome. Data provided by{" "}
            <a
              className="link"
              href="https://www.coingecko.com?utm_source=pact&utm_medium=referral"
              target="_blank"
              rel="noopener noreferrer"
            >
              CoinGecko
            </a>
          </span>
          <Link className="link" href={`/insights?days=${snapshot.days}`}>
            Full analysis <ArrowUpRight size={12} />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function Landing({ snapshot }: { snapshot: Snapshot | null }) {
  const [paid, setPaid] = useState(1);
  const [faq, setFaq] = useState<number | null>(0);
  const held = TOTAL - paid * 1500;
  return (
    <>
      <header className="site-nav">
        <div className="container">
          <Logo />
          <nav className="site-links" aria-label="Main">
            <Link href="/insights">Payout risk</Link>
            <a href="#how">How it works</a>
            <a href="#escrow">Escrow</a>
            <a href="#fine-print">Fine print</a>
          </nav>
          <div className="site-actions">
            <ThemeToggle />
            <ButtonLink href="/insights" size="sm">
              See payout risk
            </ButtonLink>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section className="container hero">
          <div className="hero-copy">
            <Badge tone="accent">Payout risk analytics for Solana</Badge>
            <h1 className="mt-4">
              Know what you’ll really be paid.
            </h1>
            <p className="hero-lede">
              A year of CoinGecko data shows what each Solana payout token would
              really have been worth by release day. Then lock the deal in with
              milestone escrow.
            </p>
            <div className="cluster">
              <ButtonLink href="/insights" size="lg">
                <TrendingDown size={18} />
                See payout risk
              </ButtonLink>
              <ButtonLink href="/agreements/new" variant="secondary" size="lg">
                <Plus size={18} />
                Create an agreement
              </ButtonLink>
            </div>
            <div className="hero-foot">
              <span>
                <Database size={15} /> 365 days of CoinGecko data
              </span>
              <span>
                <TrendingDown size={15} /> 8 Solana payout tokens
              </span>
              <span>
                <Wallet size={15} /> Live mainnet wallet check
              </span>
            </div>
          </div>

          {snapshot ? (
            <SnapshotCard snapshot={snapshot} />
          ) : (
            <EscrowDemo paid={paid} setPaid={setPaid} held={held} />
          )}
        </section>

        <section id="how" className="section">
          <div className="container">
            <div className="section-head">
              <h2>From the numbers to a signed deal.</h2>
              <p>
                Choose the payout token with real data, then let a Solana
                program hold the money until each milestone is approved.
              </p>
            </div>
            <ol className="steps">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="escrow" className="section">
          <div className="container hero escrow-section">
            <div className="hero-copy">
              <Badge tone="accent">
                <LockKeyhole size={12} aria-hidden="true" /> Pact escrow, Solana
                Devnet
              </Badge>
              <h2 className="section-title mt-4">Then lock it in.</h2>
              <p className="hero-lede">
                Pick the payout token with the numbers in front of you, fund
                every milestone once, and release each payment as the work is
                approved. Click a milestone to see it move.
              </p>
              <div className="cluster">
                <ButtonLink href="/demo" variant="secondary">
                  Try the sample workspace
                </ButtonLink>
              </div>
            </div>
            <EscrowDemo paid={paid} setPaid={setPaid} held={held} />
          </div>
        </section>

        <section id="fine-print" className="section">
          <div className="container faq">
            <div className="faq-intro">
              <h2>The fine print, up front.</h2>
              <p>
                Escrow guarantees the money is there. It doesn’t judge whether
                the work is good. Here’s exactly where the limits are.
              </p>
              <Badge tone="warning">
                <Timer size={12} aria-hidden="true" /> Devnet preview, test
                tokens only
              </Badge>
            </div>
            <div className="faq-list">
              {FAQ.map((item, i) => (
                <div className="faq-item" key={item.q}>
                  <h3>
                    <button
                      onClick={() => setFaq(faq === i ? null : i)}
                      aria-expanded={faq === i}
                      aria-controls={`faq-${i}`}
                    >
                      {item.q}
                      <Plus size={18} />
                    </button>
                  </h3>
                  {faq === i && <p id={`faq-${i}`}>{item.a}</p>}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <div className="cta-band">
              <div>
                <h2>Start your next project on solid ground.</h2>
                <p>Takes about two minutes and a wallet signature.</p>
              </div>
              <ButtonLink href="/agreements/new" size="lg">
                Create an agreement
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container">
          <Logo />
          <nav aria-label="Footer">
            <Link href="/demo">Sample workspace</Link>
            <a href="#fine-print">Fine print</a>
            <Link href="/dashboard">Open app</Link>
          </nav>
          <span className="network-pill">Built on Solana</span>
        </div>
      </footer>
    </>
  );
}

function EscrowDemo({
  paid,
  setPaid,
  held,
}: {
  paid: number;
  setPaid: (n: number) => void;
  held: number;
}) {
  return (
    <div className="escrow-demo">
      <div className="card card-glass escrow-card">
        <div className="spread">
          <div>
            <p className="tiny muted">Aster Studio and Jamie Lee</p>
            <h2 className="card-title">Aster brand identity</h2>
          </div>
          <Badge tone={paid === 3 ? "success" : "warning"}>
            {paid === 3 ? "Completed" : "In progress"}
          </Badge>
        </div>
        <div className="stack-sm">
          <span className="balance-label">
            <LockKeyhole size={14} /> Held in escrow
          </span>
          <Amount
            className="escrow-balance"
            value={
              <NumberTicker
                value={held.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                })}
              />
            }
            unit="USDC"
          />
        </div>
        <div
          className="meter"
          role="progressbar"
          aria-label="Paid to freelancer"
          aria-valuenow={Math.round((paid / 3) * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span
            className="meter-fill"
            style={
              { "--progress": `${(paid / 3) * 100}%` } as React.CSSProperties
            }
          />
        </div>
        <div
          className="escrow-milestones"
          role="group"
          aria-label="Pick how many milestones are paid"
        >
          {MILESTONES.map((m, i) => {
            const done = i < paid;
            return (
              <button
                key={m.title}
                className={`escrow-milestone ${done ? "is-done" : ""}`}
                aria-pressed={paid === i + 1}
                onClick={() => setPaid(paid === i + 1 ? i : i + 1)}
              >
                <span className="node">
                  {done ? <Check size={13} /> : i + 1}
                </span>
                <span>
                  {m.title}
                  <small>
                    {done
                      ? "Released"
                      : i === paid
                        ? "Ready for review"
                        : "Upcoming"}
                  </small>
                </span>
                <Amount value={m.amount.toLocaleString("en-US")} unit="USDC" />
              </button>
            );
          })}
        </div>
      </div>
      <p className="escrow-caption">
        Interactive example with made-up amounts. Click a milestone.
      </p>
    </div>
  );
}
