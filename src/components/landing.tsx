"use client";
import Link from "next/link";
import { useState } from "react";
import {
  Check,
  Globe2,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { Amount, Badge, ButtonLink, Logo, NumberTicker } from "./ui";
import { ThemeToggle } from "./theme-toggle";

const MILESTONES = [
  { title: "Discovery and direction", amount: 1500 },
  { title: "Visual identity", amount: 1500 },
  { title: "Guidelines and handoff", amount: 1500 },
];
const TOTAL = MILESTONES.reduce((n, m) => n + m.amount, 0);

const STEPS = [
  {
    title: "Agree on the work",
    text: "Set the scope, the freelancer’s wallet, and what each milestone is worth.",
  },
  {
    title: "Fund it once",
    text: "The client deposits the full amount into an escrow account that only the program controls.",
  },
  {
    title: "Release as you go",
    text: "The freelancer submits a milestone. The client reviews it and releases that payment, and only that payment.",
  },
];

const FAQ = [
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

export default function Landing() {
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
            <a href="#fine-print">Fine print</a>
            <Link href="/demo">Sample workspace</Link>
          </nav>
          <div className="site-actions">
            <ThemeToggle />
            <ButtonLink href="/dashboard" size="sm">
              Open app
            </ButtonLink>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section className="container hero">
          <div className="hero-copy">
            <Badge tone="accent">Live on Solana Devnet</Badge>
            <h1 className="mt-4">
              Good work.
              <br />
              Common ground.
            </h1>
            <p className="hero-lede">
              Milestone escrow for freelancers and the people who hire them.
              Fund the work once, release it piece by piece.
            </p>
            <div className="cluster">
              <ButtonLink href="/agreements/new" size="lg">
                <Plus size={18} />
                Create an agreement
              </ButtonLink>
              <ButtonLink href="/demo" variant="secondary" size="lg">
                Try the sample
              </ButtonLink>
            </div>
            <div className="hero-foot">
              <span>
                <LockKeyhole size={15} /> Funded before work starts
              </span>
              <span>
                <Globe2 size={15} /> Paid in seconds, anywhere
              </span>
              <span>
                <ShieldCheck size={15} /> No custodian
              </span>
            </div>
          </div>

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
                  value={<NumberTicker value={held.toLocaleString("en-US", { minimumFractionDigits: 2 })} />}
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
                  style={{ "--progress": `${(paid / 3) * 100}%` } as React.CSSProperties}
                />
              </div>
              <div className="escrow-milestones" role="group" aria-label="Pick how many milestones are paid">
                {MILESTONES.map((m, i) => {
                  const done = i < paid;
                  return (
                    <button
                      key={m.title}
                      className={`escrow-milestone ${done ? "is-done" : ""}`}
                      aria-pressed={paid === i + 1}
                      onClick={() => setPaid(paid === i + 1 ? i : i + 1)}
                    >
                      <span className="node">{done ? <Check size={13} /> : i + 1}</span>
                      <span>
                        {m.title}
                        <small>{done ? "Released" : i === paid ? "Ready for review" : "Upcoming"}</small>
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
        </section>

        <section id="how" className="section">
          <div className="container">
            <div className="section-head">
              <h2>From handshake to paid in full.</h2>
              <p>
                Both sides see the same agreement, the same balance and the
                same history, straight from the chain.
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

        <section id="fine-print" className="section">
          <div className="container faq">
            <div className="faq-intro">
              <h2>The fine print, up front.</h2>
              <p>
                Escrow guarantees the money is there. It doesn’t judge whether
                the work is good. Here’s exactly where the limits are.
              </p>
              <Badge tone="warning">
                <Timer size={12} aria-hidden="true" /> Devnet preview, test tokens only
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
