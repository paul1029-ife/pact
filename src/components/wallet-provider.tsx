"use client";
import { useMemo, useState, type ReactNode } from "react";
import {
  ConnectionProvider,
  WalletProvider,
  useWallet,
} from "@solana/wallet-adapter-react";
import {
  WalletModalProvider,
  useWalletModal,
} from "@solana/wallet-adapter-react-ui";
import { Wallet, Copy, LogOut, ExternalLink, X, Check } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { ToastProvider } from "./tx";
import { Amount, NumberTicker, Skeleton, solscanAccount } from "./ui";
import { useWalletBalances } from "@/lib/hooks";
import { shortAddress } from "@/lib/api-client";

export function Providers({ children }: { children: ReactNode }) {
  const endpoint =
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
  // Wallet Standard discovers installed wallets (Phantom, Backpack, Solflare…)
  // without bundling individual adapters.
  const wallets = useMemo(() => [], []);
  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <ToastProvider>{children}</ToastProvider>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

export function WalletControl({ block = false }: { block?: boolean }) {
  const { publicKey, disconnect, connecting, wallet } = useWallet();
  const { setVisible } = useWalletModal();
  const balances = useWalletBalances();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const symbol = process.env.NEXT_PUBLIC_TOKEN_SYMBOL || "TOKEN";

  if (!publicKey)
    return (
      <button
        className={`btn btn-primary wallet-btn ${block ? "btn-block" : ""}`}
        onClick={() => setVisible(true)}
        disabled={connecting}
      >
        <Wallet size={16} />
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
    );
  const address = publicKey.toBase58();
  return (
    <Dialog.Root onOpenChange={(open) => open && balances.refresh()}>
      <Dialog.Trigger
        className="btn btn-secondary btn-sm wallet-btn"
        aria-label={`Wallet ${address}`}
      >
        <span className="dot" aria-hidden="true" />
        <span className="mono">{shortAddress(address)}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog">
          <Dialog.Title className="dialog-title">
            {wallet?.adapter.name ?? "Wallet"}
          </Dialog.Title>
          <Dialog.Description className="dialog-description">
            Connected to Solana Devnet. Test tokens have no monetary value.
          </Dialog.Description>
          <div className="wallet-address-box address">{address}</div>
          <dl className="kv">
            <div>
              <dt>SOL for fees</dt>
              <dd>
                {balances.loading && !balances.data ? (
                  <Skeleton width="40%" />
                ) : balances.data?.sol != null ? (
                  <Amount value={<NumberTicker value={balances.data.sol} />} unit="SOL" />
                ) : (
                  <span className="muted">Unavailable</span>
                )}
              </dd>
            </div>
            {process.env.NEXT_PUBLIC_TOKEN_MINT && (
              <div>
                <dt>{symbol} test tokens</dt>
                <dd>
                  {balances.loading && !balances.data ? (
                    <Skeleton width="40%" />
                  ) : balances.data?.token != null ? (
                    <Amount
                      value={<NumberTicker value={balances.data.token} />}
                      unit={symbol}
                    />
                  ) : (
                    <span className="muted">Unavailable</span>
                  )}
                </dd>
              </div>
            )}
          </dl>
          {(error || balances.error) && (
            <p role="alert" className="callout callout-danger">
              {error || balances.error}
            </p>
          )}
          <div className="cluster">
            <button
              className="btn btn-secondary btn-sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(address);
                  setCopied(true);
                  setError(null);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  setError(
                    "Clipboard access is blocked. Select and copy the address above.",
                  );
                }
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "Copied" : "Copy address"}
            </button>
            <a
              className="btn btn-secondary btn-sm"
              href={solscanAccount(address)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={14} />
              Solscan
            </a>
          </div>
          <button
            className="btn btn-danger btn-block"
            onClick={async () => {
              try {
                await fetch("/api/wallet/session", { method: "DELETE" }).catch(
                  () => undefined,
                );
              } finally {
                await disconnect().catch(() =>
                  setError(
                    "Your wallet didn’t disconnect. Try again from the wallet extension.",
                  ),
                );
              }
            }}
          >
            <LogOut size={16} />
            Disconnect
          </button>
          <Dialog.Close className="icon-btn dialog-close" aria-label="Close">
            <X size={18} />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
