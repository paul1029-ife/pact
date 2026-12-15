"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, Plus, FlaskConical, Home, ShieldCheck, UserRound, TrendingDown } from "lucide-react";
import { Logo } from "./ui";
import { ThemeToggle } from "./theme-toggle";
import { WalletControl } from "./wallet-provider";

export function WorkspaceShell({
  children,
  demo = false,
}: {
  children: React.ReactNode;
  demo?: boolean;
}) {
  const path = usePathname();
  const nav = [
    { href: demo ? "/demo" : "/dashboard", label: "Agreements", short: "Agreements", icon: LayoutGrid },
    { href: "/agreements/new", label: "New agreement", short: "New", icon: Plus },
    { href: "/insights", label: "Payout risk", short: "Risk", icon: TrendingDown },
    {
      href: demo ? "/dashboard" : "/demo",
      label: demo ? "Live workspace" : "Sample workspace",
      short: demo ? "Live" : "Sample",
      icon: FlaskConical,
    },
  ];
  const title = path.startsWith("/insights")
    ? "Payout risk"
    : path.startsWith("/agreements/new")
    ? "New agreement"
    : path.startsWith("/agreements/") || path.startsWith("/demo/agreement")
      ? "Agreement"
      : "Agreements";
  return (
    <div className="shell">
      <aside className="sidebar">
        <Logo />
        <nav className="sidebar-nav" aria-label="Workspace">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="nav-item"
              aria-current={path === n.href ? "page" : undefined}
            >
              <n.icon size={16} />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="sidebar-note">
            <strong className="inline-icon">
              <ShieldCheck size={14} aria-hidden="true" /> Devnet only
            </strong>
            Unaudited escrow. Use test tokens, never real funds.
          </div>
          <Link
            className="nav-item"
            href="/account"
            aria-current={path === "/account" ? "page" : undefined}
          >
            <UserRound size={16} />
            Account
          </Link>
          <Link className="nav-item" href="/">
            <Home size={16} />
            Pact home
          </Link>
        </div>
      </aside>
      <div>
        <header className="topbar">
          <span className="topbar-brand">
            <Logo />
          </span>
          <span className="topbar-title">{title}</span>
          <div className="topbar-actions">
            <span className="network-pill">Solana Devnet</span>
            <ThemeToggle />
            {demo ? (
              <span className="badge badge-accent">Sample data</span>
            ) : (
              <WalletControl />
            )}
          </div>
        </header>
        <main id="main-content" className="workspace">
          {demo && (
            <div className="sample-banner">
              <FlaskConical size={16} aria-hidden="true" />
              You’re looking at sample data. No wallet or funds are involved.
              <Link className="link" href="/dashboard">
                Open the live workspace
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Workspace">
        {nav.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={path === n.href ? "page" : undefined}
          >
            <n.icon size={20} />
            {n.short}
          </Link>
        ))}
        <Link href="/account" aria-current={path === "/account" ? "page" : undefined}>
          <UserRound size={20} />
          Account
        </Link>
      </nav>
    </div>
  );
}
