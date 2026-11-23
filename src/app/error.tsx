"use client";
import { AlertTriangle } from "lucide-react";
import { Logo } from "@/components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" className="container standalone">
      <Logo />
      <div className="card">
        <div className="empty is-error" role="alert">
          <span className="empty-icon">
            <AlertTriangle size={22} />
          </span>
          <h1>This page didn’t load</h1>
          <p>
            Something failed while rendering. If you were mid-transaction,
            refresh the agreement to check its on-chain state before trying
            again.
          </p>
          <div className="cluster">
            <button className="btn btn-primary" onClick={reset}>
              Try again
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
