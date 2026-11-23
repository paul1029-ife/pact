"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Inbox } from "lucide-react";

export function Logo({ href = "/" }: { href?: string }) {
  // Unique per instance: a hidden duplicate (e.g. desktop sidebar on mobile)
  // would otherwise own the shared id and blank out the gradient.
  const gradient = `pact-mark-${useId().replace(/:/g, "")}`;
  return (
    <Link href={href} className="brand" aria-label="Pact home">
      <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className="mark-a" />
            <stop offset="1" className="mark-b" />
          </linearGradient>
        </defs>
        <path
          d="M5 9.5C5 6.46 7.46 4 10.5 4h5v7h-5a2 2 0 0 0-2 2v10H5V9.5Z"
          fill={`url(#${gradient})`}
        />
        <path
          d="M27 22.5a5.5 5.5 0 0 1-5.5 5.5h-5v-7h5a2 2 0 0 0 2-2V9H27v13.5Z"
          fill={`url(#${gradient})`}
        />
        <path d="M12 13h8v6h-8z" fill="currentColor" />
      </svg>
      pact
    </Link>
  );
}

export type Tone = "neutral" | "success" | "warning" | "danger" | "accent";
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: Tone;
}) {
  return (
    <span className={`badge ${tone === "neutral" ? "" : `badge-${tone}`}`}>
      {children}
    </span>
  );
}

/** Monospace, tabular amount with a unit label. `value` is already formatted. */
export function Amount({
  value,
  unit,
  className = "",
}: {
  value: ReactNode;
  unit?: string;
  className?: string;
}) {
  return (
    <span className={`amount ${className}`}>
      {value}
      {unit && <small>{unit}</small>}
    </span>
  );
}

/**
 * Animates between numeric strings (e.g. "1,250.00") over --duration-slow.
 * Decimal places are preserved from the target. Respects reduced motion.
 */
export function NumberTicker({ value }: { value: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = parse(from.current);
    const end = parse(value);
    from.current = value;
    if (
      start === null ||
      end === null ||
      start === end ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setShown(value);
      return;
    }
    const decimals = value.split(".")[1]?.length ?? 0;
    const duration =
      parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(
          "--duration-slow",
        ),
      ) || 0;
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = duration ? Math.min(1, (now - t0) / duration) : 1;
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(
        (start + (end - start) * eased).toLocaleString("en-US", {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }),
      );
      if (p < 1) frame = requestAnimationFrame(tick);
      else setShown(value);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown}</>;
}
function parse(text: string) {
  const n = Number(text.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function Skeleton({
  variant = "text",
  width,
}: {
  variant?: "text" | "title" | "value";
  width?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`skeleton skeleton-${variant}`}
      style={width ? { width } : undefined}
    />
  );
}

export function EmptyState({
  title,
  children,
  icon,
  actions,
  heading = "h2",
}: {
  title: string;
  children?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  heading?: "h1" | "h2";
}) {
  const H = heading;
  return (
    <div className="empty">
      <span className="empty-icon">{icon ?? <Inbox size={22} />}</span>
      <H>{title}</H>
      {children && <div className="stack-sm">{children}</div>}
      {actions && <div className="cluster">{actions}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Couldn’t load this from Solana",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="empty is-error" role="alert">
      <span className="empty-icon">
        <AlertTriangle size={22} />
      </span>
      <h2>{title}</h2>
      <p>{message}</p>
      {onRetry && (
        <div className="cluster">
          <button className="btn btn-secondary" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  size,
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "lg";
}) {
  return (
    <Link
      className={`btn btn-${variant} ${size ? `btn-${size}` : ""}`}
      href={href}
    >
      {children}
    </Link>
  );
}

export const solscanTx = (signature: string) =>
  `https://solscan.io/tx/${signature}?cluster=devnet`;
export const solscanAccount = (address: string) =>
  `https://solscan.io/account/${address}?cluster=devnet`;
