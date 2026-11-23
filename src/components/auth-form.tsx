"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, UserRound } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { EmptyState } from "./ui";

type AuthFailure = { status?: number; code?: string; message?: string };
/** Maps both returned `{ error }` values and thrown HTTP errors to UI copy. */
function describe(err: AuthFailure | undefined, signUp: boolean) {
  const code = err?.code ?? "";
  if (/INVALID_EMAIL_OR_PASSWORD|INVALID_PASSWORD|USER_NOT_FOUND/i.test(code) || (!signUp && err?.status === 401))
    return "That email and password don’t match an account.";
  if (/USER_ALREADY_EXISTS/i.test(code) || err?.status === 422)
    return "An account with this email already exists. Sign in instead.";
  if (/PASSWORD_TOO_SHORT/i.test(code)) return "Use a password of at least 8 characters.";
  if (/INVALID_EMAIL/i.test(code)) return "Enter a valid email address.";
  if (err?.status === 429) return "Too many attempts. Wait a minute and try again.";
  if (err?.status === undefined) return "Couldn’t reach the account service. Check your connection and try again.";
  return err.message || "Something went wrong. Try again.";
}

/** Only same-origin relative paths are accepted as post-login targets. */
function safeRedirect(target?: string) {
  if (!target || !target.startsWith("/") || target.startsWith("//") || target.includes("\\"))
    return "/account";
  return target;
}

export function AuthForm({
  view,
  enabled,
  redirectTo,
}: {
  view: "sign-in" | "sign-up";
  enabled: boolean;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const signUp = view === "sign-up";

  if (!enabled)
    return (
      <section className="card auth-card">
        <EmptyState icon={<UserRound size={22} />} title="Accounts aren’t enabled here" heading="h1">
          <p>
            This deployment has no Neon Auth configured. Your wallet still works
            for everything on Pact.
          </p>
        </EmptyState>
      </section>
    );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setPending(true);
    try {
      const { error } = signUp
        ? await authClient.signUp.email({ name: name.trim() || email.split("@")[0], email, password })
        : await authClient.signIn.email({ email, password });
      if (error) {
        setError(describe(error as AuthFailure, signUp));
        return;
      }
      router.push(safeRedirect(redirectTo));
      router.refresh();
    } catch (e) {
      // The Neon client throws HTTP errors ({ status, code, message }) for non-2xx.
      setError(describe(e as AuthFailure, signUp));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card auth-card">
      <form className="stack-lg" onSubmit={submit} noValidate>
        <div className="stack-sm">
          <h1 className="card-title">{signUp ? "Create your Pact account" : "Sign in to Pact"}</h1>
          <p className="muted small">
            An account keeps your profile and linked wallets in one place. Funds
            and approvals always stay with your wallet.
          </p>
        </div>
        {signUp && (
          <label className="field">
            <span className="field-label">Name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
        )}
        <label className="field">
          <span className="field-label">Email</span>
          <input
            className="input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            aria-invalid={!!error}
          />
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <input
            className="input"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={signUp ? "new-password" : "current-password"}
            aria-invalid={!!error}
          />
          {signUp && <span className="field-help">At least 8 characters.</span>}
        </label>
        {error && (
          <div className="callout callout-danger" role="alert">
            <AlertTriangle size={18} />
            <div>{error}</div>
          </div>
        )}
        <button className="btn btn-primary btn-block" type="submit" disabled={pending}>
          {pending ? (signUp ? "Creating account…" : "Signing in…") : signUp ? "Create account" : "Sign in"}
        </button>
        <p className="small muted">
          {signUp ? "Already have an account? " : "New to Pact? "}
          <Link
            className="link"
            href={`/auth/${signUp ? "sign-in" : "sign-up"}${redirectTo ? `?redirectTo=${encodeURIComponent(redirectTo)}` : ""}`}
          >
            {signUp ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </form>
    </section>
  );
}
