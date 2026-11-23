"use client";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  LoaderCircle,
  PenLine,
  X,
} from "lucide-react";
import { solscanTx } from "./ui";
import { messageOf } from "@/lib/api-client";
import { TransactionConfirmationError, type TransactionProgress } from "@/lib/chain";

/* ── Toasts ──────────────────────────────────────────────────────────── */

type ToastTone = "info" | "success" | "error" | "pending";
interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
  signature?: string;
}
interface ToastApi {
  push(toast: Omit<Toast, "id">): number;
  update(id: number, toast: Partial<Omit<Toast, "id">>): void;
  dismiss(id: number): void;
}
const ToastContext = createContext<ToastApi | null>(null);
const AUTO_DISMISS_MS = 6000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((all) => all.filter((t) => t.id !== id));
  }, []);
  const schedule = useCallback(
    (id: number, tone: ToastTone) => {
      clearTimeout(timers.current.get(id));
      // Pending and error toasts stay until resolved or dismissed.
      if (tone === "success" || tone === "info")
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), AUTO_DISMISS_MS),
        );
    },
    [dismiss],
  );
  const api = useMemo<ToastApi>(
    () => ({
      push(toast) {
        const id = next.current++;
        setToasts((all) => [...all.slice(-3), { ...toast, id }]);
        schedule(id, toast.tone);
        return id;
      },
      update(id, patch) {
        setToasts((all) =>
          all.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        );
        if (patch.tone) schedule(id, patch.tone);
      },
      dismiss,
    }),
    [dismiss, schedule],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-region" aria-live="polite" aria-relevant="additions text">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast is-${t.tone}`}
            role={t.tone === "error" ? "alert" : "status"}
          >
            <span className="toast-icon">
              {t.tone === "success" ? (
                <CheckCircle2 size={18} />
              ) : t.tone === "error" ? (
                <AlertTriangle size={18} />
              ) : t.tone === "pending" ? (
                <LoaderCircle size={18} className="spin" />
              ) : (
                <CheckCircle2 size={18} />
              )}
            </span>
            <div>
              <strong>{t.title}</strong>
              {t.description && <p>{t.description}</p>}
              {t.signature && (
                <a
                  className="link"
                  href={solscanTx(t.signature)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View on Solscan <ExternalLink size={12} />
                </a>
              )}
            </div>
            <button
              className="icon-btn"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>.");
  return ctx;
}

/* ── Transaction lifecycle ───────────────────────────────────────────── */

export type TxPhase = "idle" | "signing" | "sending" | "confirmed" | "failed";
export interface TxState {
  phase: TxPhase;
  label: string;
  signature?: string;
  error?: string;
  /** True when a signature exists but confirmation is unknown. */
  uncertain?: boolean;
}
const IDLE: TxState = { phase: "idle", label: "" };

/**
 * Runs a wallet transaction and mirrors its lifecycle into local state and a
 * toast: signing → sending → confirmed | failed. The callback receives an
 * `onProgress` to forward to the chain client.
 */
export function useTransaction() {
  const toast = useToast();
  const [state, setState] = useState<TxState>(IDLE);
  const run = useCallback(
    async (
      label: string,
      send: (onProgress: TransactionProgress) => Promise<string>,
      copy: { success: string; successDetail?: string },
    ): Promise<string | null> => {
      setState({ phase: "signing", label });
      const id = toast.push({
        tone: "pending",
        title: `${label}: approve in your wallet`,
      });
      try {
        const signature = await send((p) => {
          if (p.phase === "confirming") {
            setState({ phase: "sending", label, signature: p.signature });
            toast.update(id, {
              title: `${label}: confirming on Solana`,
              signature: p.signature,
            });
          }
        });
        setState({ phase: "confirmed", label, signature });
        toast.update(id, {
          tone: "success",
          title: copy.success,
          description: copy.successDetail,
          signature,
        });
        return signature;
      } catch (e) {
        const signature =
          e instanceof TransactionConfirmationError ? e.signature : undefined;
        const message = friendlyError(e);
        setState({
          phase: "failed",
          label,
          signature,
          error: message,
          uncertain: !!signature,
        });
        toast.update(id, {
          tone: "error",
          title: signature
            ? `${label}: confirmation unknown`
            : `${label} didn’t go through`,
          description: message,
          signature,
        });
        return null;
      }
    },
    [toast],
  );
  const reset = useCallback(() => setState(IDLE), []);
  return { state, run, reset, busy: state.phase === "signing" || state.phase === "sending" };
}

function friendlyError(e: unknown) {
  const text = messageOf(e);
  if (/user rejected|rejected the request|denied/i.test(text))
    return "You declined the request in your wallet. Nothing was sent.";
  if (/insufficient (funds|lamports)/i.test(text))
    return "Not enough SOL to pay the network fee.";
  if (/blockhash not found|expired/i.test(text))
    return "The transaction expired before it confirmed. Check the agreement state, then try again.";
  return text;
}

const STEPS: { phase: TxPhase; label: string }[] = [
  { phase: "signing", label: "Sign" },
  { phase: "sending", label: "Send" },
  { phase: "confirmed", label: "Confirmed" },
];
const ORDER: Record<TxPhase, number> = {
  idle: -1,
  signing: 0,
  sending: 1,
  confirmed: 2,
  failed: 2,
};

/** Inline three-step status with a Solscan link once a signature exists. */
export function TxStatus({ state }: { state: TxState }) {
  if (state.phase === "idle") return null;
  const current = ORDER[state.phase];
  const failedAt = state.phase === "failed" ? (state.signature ? 1 : 0) : -1;
  return (
    <div
      className={`tx-flow is-${state.phase}`}
      role={state.phase === "failed" ? "alert" : "status"}
      aria-live="polite"
    >
      <ol className="tx-steps" aria-label="Transaction progress">
        {STEPS.map((s, i) => {
          const cls =
            failedAt === i
              ? "is-failed"
              : state.phase === "failed" && i > failedAt
                ? ""
                : i < current || state.phase === "confirmed"
                  ? "is-done"
                  : i === current
                    ? "is-active"
                    : "";
          return (
            <li key={s.phase} className={`tx-step ${cls}`}>
              {failedAt === i ? "Failed" : s.label}
            </li>
          );
        })}
      </ol>
      <p className="tx-message">
        {state.phase === "signing" && (
          <>
            <PenLine size={16} />
            Review and approve in your wallet. Nothing is sent until you sign.
          </>
        )}
        {state.phase === "sending" && (
          <>
            <LoaderCircle size={16} className="spin" />
            Sent. Waiting for Solana to confirm…
          </>
        )}
        {state.phase === "confirmed" && (
          <>
            <CheckCircle2 size={16} />
            {state.label} confirmed on Solana Devnet.
          </>
        )}
        {state.phase === "failed" && (
          <>
            <AlertTriangle size={16} />
            <span>
              {state.error}
              {state.uncertain &&
                " The transaction may still land. Refresh the agreement before trying again."}
            </span>
          </>
        )}
      </p>
      {state.signature && (
        <div className="tx-sig">
          <span className="mono">
            {state.signature.slice(0, 8)}…{state.signature.slice(-8)}
          </span>
          <a
            className="link"
            href={solscanTx(state.signature)}
            target="_blank"
            rel="noopener noreferrer"
          >
            View on Solscan <ExternalLink size={12} />
          </a>
        </div>
      )}
    </div>
  );
}
