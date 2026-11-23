import type { WalletContextState } from "@solana/wallet-adapter-react";
import type { AgreementMetadata, DeliverableInput } from "./validation";

export type StoredAgreement = {
  address: string;
  metadata: AgreementMetadata;
  deliverables: Array<
    DeliverableInput & {
      id?: string;
      createdAt?: string;
      commitmentHash?: string;
    }
  >;
};

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      data.error || "The request could not be completed. Please try again.",
    );
  return data as T;
}

export async function authenticate(
  wallet: Pick<WalletContextState, "publicKey" | "signMessage">,
) {
  if (!wallet.publicKey || !wallet.signMessage)
    throw new Error(
      "Connect a wallet that supports signing messages to access project metadata.",
    );
  const current = await api<{ wallet?: string | null }>("/api/wallet/session");
  if (current.wallet === wallet.publicKey.toBase58()) return;
  const challenge = await api<{ nonce: string; message: string }>(
    "/api/wallet/challenge",
    {
      method: "POST",
      body: JSON.stringify({ wallet: wallet.publicKey.toBase58() }),
    },
  );
  const signed = await wallet.signMessage(
    new TextEncoder().encode(challenge.message),
  );
  const signature = btoa(String.fromCharCode(...signed));
  await api("/api/wallet/verify", {
    method: "POST",
    body: JSON.stringify({ nonce: challenge.nonce, signature }),
  });
}

export function saveMetadata(address: string, metadata: AgreementMetadata) {
  return api(`/api/agreements`, {
    method: "POST",
    body: JSON.stringify({ address, metadata }),
  });
}
export function saveDeliverable(address: string, input: DeliverableInput) {
  return api(`/api/agreements/${address}/deliverables`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function reconcile(address: string) {
  return api(`/api/agreements/${address}/reconcile`, { method: "POST" });
}

export function formatTokens(
  amount: bigint | string,
  decimals = Number(process.env.NEXT_PUBLIC_TOKEN_DECIMALS || 6),
) {
  const value = BigInt(amount);
  const divisor = 10n ** BigInt(decimals);
  const whole = (value / divisor).toLocaleString("en-US");
  const fraction = (value % divisor)
    .toString()
    .padStart(decimals, "0")
    .replace(/0+$/, "");
  return `${whole}${fraction ? `.${fraction}` : ".00"}`;
}
export function shortAddress(value: string) {
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}
export function messageOf(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}
