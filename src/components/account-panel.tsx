"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { Link2, LogOut, Unlink, Wallet } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { api, authenticate, messageOf, shortAddress } from "@/lib/api-client";
import { WalletControl } from "./wallet-provider";
import { EmptyState, ErrorState, Skeleton, solscanAccount } from "./ui";
import { useToast } from "./tx";

type Linked = { wallet: string; linkedAt: string };

export function AccountPanel({ user }: { user: { name: string; email: string } }) {
  const router = useRouter();
  const toast = useToast();
  const wallet = useWallet();
  const [wallets, setWallets] = useState<Linked[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const connected = wallet.publicKey?.toBase58();

  const load = useCallback(async () => {
    setError("");
    try {
      setWallets((await api<{ wallets: Linked[] }>("/api/account/wallets")).wallets);
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);
  useEffect(() => {
    // Load linked wallets from Postgres on entry.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function link() {
    setBusy(true);
    try {
      await authenticate(wallet); // proves wallet ownership (signed message)
      await api("/api/account/wallets", { method: "POST" });
      toast.push({ tone: "success", title: "Wallet linked", description: shortAddress(connected!) });
      await load();
    } catch (e) {
      toast.push({ tone: "error", title: "Couldn’t link wallet", description: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }
  async function unlink(address: string) {
    setBusy(true);
    try {
      await api("/api/account/wallets", { method: "DELETE", body: JSON.stringify({ wallet: address }) });
      toast.push({ tone: "success", title: "Wallet unlinked" });
      await load();
    } catch (e) {
      toast.push({ tone: "error", title: "Couldn’t unlink wallet", description: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  const isLinked = !!connected && !!wallets?.some((w) => w.wallet === connected);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Account</h1>
          <p>{user.email}</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => void signOut()}>
          <LogOut size={15} /> Sign out
        </button>
      </div>
      <section className="card card-flush" aria-labelledby="wallets-heading">
        <div className="spread card-bar">
          <h2 id="wallets-heading" className="card-title">
            Linked wallets
          </h2>
          {!connected ? (
            <WalletControl />
          ) : (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => void link()}
              disabled={busy || isLinked}
            >
              <Link2 size={15} />
              {isLinked ? "Connected wallet is linked" : `Link ${shortAddress(connected)}`}
            </button>
          )}
        </div>
        <hr className="divider divider-flush" />
        {error ? (
          <ErrorState title="Couldn’t load linked wallets" message={error} onRetry={() => void load()} />
        ) : !wallets ? (
          <div className="position-list" aria-busy="true">
            <div className="position">
              <Skeleton variant="title" width="50%" />
            </div>
          </div>
        ) : wallets.length === 0 ? (
          <EmptyState icon={<Wallet size={22} />} title="No wallets linked yet">
            <p>
              Connect a wallet and link it. You’ll sign a message to prove you
              own it. No funds move.
            </p>
          </EmptyState>
        ) : (
          <ul className="position-list">
            {wallets.map((w) => (
              <li className="position" key={w.wallet}>
                <div className="stack-sm">
                  <a className="position-title mono link" href={solscanAccount(w.wallet)} target="_blank" rel="noopener noreferrer">
                    {shortAddress(w.wallet)}
                  </a>
                  <span className="position-meta">
                    Linked {new Date(w.linkedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    {w.wallet === connected ? ", connected now" : ""}
                  </span>
                </div>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => void unlink(w.wallet)}
                  disabled={busy}
                  aria-label={`Unlink ${w.wallet}`}
                >
                  <Unlink size={15} /> Unlink
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
