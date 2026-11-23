"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { ConfirmedSignatureInfo } from "@solana/web3.js";
import { PublicKey } from "@solana/web3.js";
import {
  fetchAgreement,
  getWalletTokenBalance,
  isChainConfigured,
  listWalletAgreements,
  type ChainAgreement,
} from "./chain";
import { formatTokens, messageOf } from "./api-client";

export interface Query<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

/**
 * Minimal async query keyed by a string. `key === null` disables it.
 * Tracks loading/error and ignores responses from superseded requests.
 */
function useQuery<T>(key: string | null, fetcher: () => Promise<T>): Query<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(key !== null);
  const generation = useRef(0);
  const latest = useRef(fetcher);
  useEffect(() => {
    latest.current = fetcher;
  });
  const refresh = useCallback(async () => {
    const id = ++generation.current;
    if (key === null) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const value = await latest.current();
      if (id === generation.current) setData(value);
    } catch (e) {
      if (id === generation.current) setError(messageOf(e));
    } finally {
      if (id === generation.current) setLoading(false);
    }
  }, [key]);
  useEffect(() => {
    // Synchronise with external RPC state whenever the key changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);
  return { data, error, loading, refresh };
}

/** SOL + configured test-token balance for the connected wallet, formatted. */
export function useWalletBalances(): Query<{
  sol: string | null;
  token: string | null;
}> {
  const { publicKey } = useWallet();
  const { connection } = useConnection();
  const key = publicKey
    ? `${publicKey.toBase58()}@${connection.rpcEndpoint}`
    : null;
  return useQuery(key, async () => {
    if (!publicKey) return { sol: null, token: null };
    const [sol, token] = await Promise.allSettled([
      connection.getBalance(publicKey),
      process.env.NEXT_PUBLIC_TOKEN_MINT
        ? getWalletTokenBalance(publicKey)
        : Promise.resolve(null),
    ]);
    return {
      sol:
        sol.status === "fulfilled"
          ? (sol.value / 1e9).toLocaleString("en-US", {
              minimumFractionDigits: 4,
              maximumFractionDigits: 4,
            })
          : null,
      token:
        token.status === "fulfilled" && token.value
          ? formatTokens(token.value.amount, token.value.decimals)
          : null,
    };
  });
}

/** Every agreement where the connected wallet is client or freelancer. */
export function useAgreements(): Query<ChainAgreement[]> & {
  configured: boolean;
} {
  const { publicKey } = useWallet();
  const configured = isChainConfigured();
  const key = publicKey?.toBase58();
  const query = useQuery(key && configured ? key : null, () =>
    listWalletAgreements(key!),
  );
  return { ...query, configured };
}

/** One agreement plus its recent signatures. */
export function useAgreement(address: string): Query<{
  agreement: ChainAgreement;
  history: ConfirmedSignatureInfo[];
}> {
  const { connection } = useConnection();
  return useQuery(`${address}@${connection.rpcEndpoint}`, async () => {
    if (!isChainConfigured())
      throw new Error(
        "The Devnet escrow program isn’t configured for this deployment.",
      );
    const agreement = await fetchAgreement(address);
    if (agreement.mint !== process.env.NEXT_PUBLIC_TOKEN_MINT)
      throw new Error(
        "This agreement uses a token this deployment doesn’t support.",
      );
    const history = await connection
      .getSignaturesForAddress(
        new PublicKey(address),
        { limit: 12 },
        "confirmed",
      )
      .catch(() => []);
    return { agreement, history };
  });
}
