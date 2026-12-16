/**
 * Typed Pact client built from the Anchor IDL (src/lib/idl, copied from
 * target/ by `npm run idl:sync` after `anchor build`).
 *
 * Instructions are built with the IDL coder; signing goes through the
 * connected wallet's `signTransaction` so the UI can observe each phase
 * (signing → sending → confirmed) and keep the signature before broadcast.
 */
import { Buffer } from "buffer";
import { BN, Program, type IdlAccounts } from "@anchor-lang/core";
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
  getMint,
} from "@solana/spl-token";
import idlJson from "./idl/pact.json";
import type { Pact } from "./idl/pact";

/* ── Constants & PDA seeds (mirror programs/pact/src/lib.rs) ─────────── */

export const AGREEMENT_SEED = Buffer.from("agreement");
export const VAULT_SEED = Buffer.from("vault");
export const MAX_MILESTONES = 8;
// Full Devnet genesis hash (`solana genesis-hash -ud`).
export const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

/* ── Types ───────────────────────────────────────────────────────────── */

export interface EscrowWallet {
  publicKey: PublicKey;
  signTransaction<T extends Transaction>(transaction: T): Promise<T>;
}
export type AgreementStatus = "initialized" | "funded" | "completed" | "refunded";
type RawAgreement = IdlAccounts<Pact>["agreement"];
export interface ChainAgreement {
  address: string;
  client: string;
  freelancer: string;
  mint: string;
  idHex: string;
  commitmentHex: string;
  totalAmount: bigint;
  releasedAmount: bigint;
  vaultBalance: bigint;
  mintDecimals: number;
  status: AgreementStatus;
  refundRequester: string | null;
  milestones: {
    amount: bigint;
    submitted: boolean;
    released: boolean;
    submissionHashHex: string;
  }[];
}
export type TransactionProgress = (state: {
  phase: "awaiting-signature" | "confirming" | "confirmed";
  signature?: string;
  lastValidBlockHeight?: number;
}) => void;

export class TransactionConfirmationError extends Error {
  constructor(
    message: string,
    public readonly signature: string,
    public readonly agreementAddress?: string,
  ) {
    super(message);
    this.name = "TransactionConfirmationError";
  }
}

/* ── Configuration ───────────────────────────────────────────────────── */

let connection: Connection | undefined;
export function getConnection() {
  return (connection ??= new Connection(
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com",
    "confirmed",
  ));
}
export function getProgramId() {
  const id = process.env.NEXT_PUBLIC_ESCROW_PROGRAM_ID;
  if (!id) throw new Error("The Devnet escrow program isn’t configured.");
  return new PublicKey(id);
}
export function isChainConfigured() {
  try {
    getProgramId();
    return !!process.env.NEXT_PUBLIC_TOKEN_MINT && !!new PublicKey(process.env.NEXT_PUBLIC_TOKEN_MINT);
  } catch {
    return false;
  }
}

let program: Program<Pact> | undefined;
let programKey = "";
/** Read/instruction-building program. The IDL address is overridden by env. */
export function getProgram(): Program<Pact> {
  const id = getProgramId().toBase58();
  if (!program || programKey !== id) {
    program = new Program<Pact>({ ...(idlJson as Pact), address: id }, {
      connection: getConnection(),
    });
    programKey = id;
  }
  return program;
}

/* ── PDAs ────────────────────────────────────────────────────────────── */

function hashBytes(hex: string) {
  if (!/^[a-f\d]{64}$/i.test(hex))
    throw new Error("Expected a 32-byte hex value.");
  return Buffer.from(hex, "hex");
}
/** Agreement PDA: ["agreement", client, id]. */
export function deriveAgreementAddress(client: PublicKey, idHex: string) {
  return PublicKey.findProgramAddressSync(
    [AGREEMENT_SEED, client.toBuffer(), hashBytes(idHex)],
    getProgramId(),
  )[0];
}
/** Vault PDA: ["vault", agreement]. */
export function deriveVaultAddress(agreement: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [VAULT_SEED, agreement.toBuffer()],
    getProgramId(),
  )[0];
}

/* ── Decoding ────────────────────────────────────────────────────────── */

const hex = (bytes: number[] | Uint8Array) => Buffer.from(bytes).toString("hex");
const big = (n: BN) => BigInt(n.toString());
export function statusOf(raw: RawAgreement["status"]): AgreementStatus {
  const key = Object.keys(raw)[0];
  if (key === "initialized" || key === "funded" || key === "completed" || key === "refunded")
    return key;
  throw new Error(`Unknown agreement status: ${key}`);
}
/** Converts the IDL-decoded account and checks internal consistency. */
export function toChainAgreement(
  address: string,
  raw: RawAgreement,
): Omit<ChainAgreement, "vaultBalance" | "mintDecimals"> {
  const milestones = raw.milestones.map((m) => ({
    amount: big(m.amount),
    submitted: m.submitted,
    released: m.released,
    submissionHashHex: hex(m.submissionHash),
  }));
  const totalAmount = big(raw.totalAmount);
  const releasedAmount = big(raw.releasedAmount);
  if (
    milestones.reduce((n, m) => n + m.amount, 0n) !== totalAmount ||
    milestones.reduce((n, m) => n + (m.released ? m.amount : 0n), 0n) !== releasedAmount
  )
    throw new Error("Agreement financial state is inconsistent.");
  const idHex = hex(raw.id);
  if (deriveAgreementAddress(raw.client, idHex).toBase58() !== address)
    throw new Error("Agreement address doesn’t match its client and id.");
  return {
    address,
    client: raw.client.toBase58(),
    freelancer: raw.freelancer.toBase58(),
    mint: raw.mint.toBase58(),
    idHex,
    commitmentHex: hex(raw.commitment),
    totalAmount,
    releasedAmount,
    status: statusOf(raw.status),
    refundRequester: raw.refundRequester?.toBase58() ?? null,
    milestones,
  };
}
/** Decode raw account bytes with the IDL coder (validates discriminator). */
export function decodeAgreement(address: string, data: Buffer) {
  return toChainAgreement(
    address,
    getProgram().coder.accounts.decode<RawAgreement>("agreement", data),
  );
}

/* ── Reads ───────────────────────────────────────────────────────────── */

async function withVault(
  state: Omit<ChainAgreement, "vaultBalance" | "mintDecimals">,
): Promise<ChainAgreement> {
  const pubkey = new PublicKey(state.address);
  const [vault, mint] = await Promise.all([
    getAccount(getConnection(), deriveVaultAddress(pubkey), "confirmed", TOKEN_PROGRAM_ID),
    getMint(getConnection(), new PublicKey(state.mint), "confirmed", TOKEN_PROGRAM_ID),
  ]);
  if (!vault.owner.equals(pubkey) || vault.mint.toBase58() !== state.mint)
    throw new Error("Escrow vault authority or mint mismatch.");
  return { ...state, vaultBalance: vault.amount, mintDecimals: mint.decimals };
}

export async function fetchAgreement(address: string): Promise<ChainAgreement> {
  let key: PublicKey;
  try {
    key = new PublicKey(address);
  } catch {
    throw new Error("That isn’t a valid Solana address.");
  }
  const raw = await getProgram()
    .account.agreement.fetchNullable(key, "confirmed")
    .catch((e: unknown) => {
      if (/discriminator|owner|AccountOwnedByWrongProgram/i.test(String(e)))
        throw new Error("This address isn’t a Pact agreement.");
      throw e;
    });
  if (!raw)
    throw new Error(
      "No agreement at this address on Devnet. It may still be confirming, or it was closed.",
    );
  return withVault(toChainAgreement(address, raw));
}

/** Agreements where `wallet` is client (offset 8) or freelancer (offset 40). */
export async function listWalletAgreements(
  wallet: PublicKey | string,
): Promise<ChainAgreement[]> {
  const bytes = typeof wallet === "string" ? wallet : wallet.toBase58();
  const lists = await Promise.all(
    [8, 40].map((offset) =>
      getProgram().account.agreement.all([{ memcmp: { offset, bytes } }]),
    ),
  );
  const seen = new Map<string, RawAgreement>();
  for (const { publicKey, account } of lists.flat())
    seen.set(publicKey.toBase58(), account);
  return Promise.all(
    [...seen].map(([address, raw]) => withVault(toChainAgreement(address, raw))),
  );
}

export async function getWalletTokenBalance(
  wallet: PublicKey,
  mintAddress?: PublicKey | string,
) {
  const mint = new PublicKey(mintAddress || process.env.NEXT_PUBLIC_TOKEN_MINT || "");
  const metadata = await getMint(getConnection(), mint, "confirmed", TOKEN_PROGRAM_ID);
  const ata = getAssociatedTokenAddressSync(mint, wallet);
  const info = await getConnection().getAccountInfo(ata, "confirmed");
  const amount = info
    ? (await getAccount(getConnection(), ata, "confirmed", TOKEN_PROGRAM_ID)).amount
    : 0n;
  return { amount, decimals: metadata.decimals };
}

/* ── Sending ─────────────────────────────────────────────────────────── */

async function assertDevnet() {
  const genesis = await getConnection().getGenesisHash();
  const localTest =
    process.env.NODE_ENV === "test" && process.env.PACT_ALLOW_LOCAL_VALIDATOR === "1";
  if (genesis !== DEVNET_GENESIS && !localTest)
    throw new Error("Pact only signs transactions on Solana Devnet.");
  const info = await getConnection().getAccountInfo(getProgramId(), "confirmed");
  if (!info?.executable)
    throw new Error("The configured Pact program isn’t deployed on this network.");
}

function encodeBase58(bytes: Uint8Array) {
  const chars = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let n = 0n;
  for (const b of bytes) n = (n << 8n) + BigInt(b);
  let out = "";
  while (n) {
    out = chars[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = "1" + out;
  }
  return out;
}

/** Map an Anchor program error in simulation logs to its IDL message. */
export function programErrorMessage(error: unknown): string | null {
  const text = error instanceof Error ? error.message : String(error);
  const logs: string[] =
    (error as { logs?: string[] })?.logs ??
    (error as { transactionLogs?: string[] })?.transactionLogs ??
    [];
  const code = [text, ...logs].join("\n").match(/Error Code: (\w+)/)?.[1];
  const hexCode = text.match(/custom program error: 0x([0-9a-f]+)/i)?.[1];
  const errors = (idlJson as Pact).errors ?? [];
  const found = code
    ? errors.find((e) => e.name.toLowerCase() === code.toLowerCase())
    : hexCode
      ? errors.find((e) => e.code === parseInt(hexCode, 16))
      : undefined;
  return found?.msg ?? null;
}

async function send(
  wallet: EscrowWallet,
  instructions: TransactionInstruction[],
  address?: string,
  onProgress?: TransactionProgress,
) {
  await assertDevnet();
  const latest = await getConnection().getLatestBlockhash("confirmed");
  const transaction = new Transaction().add(...instructions);
  transaction.feePayer = wallet.publicKey;
  transaction.recentBlockhash = latest.blockhash;
  onProgress?.({ phase: "awaiting-signature", lastValidBlockHeight: latest.lastValidBlockHeight });
  const signed = await wallet.signTransaction(transaction);
  if (!signed.signature) throw new Error("The wallet didn’t sign this transaction.");
  // Keep the signature before broadcasting: transport can fail after the RPC accepted it.
  const signature = encodeBase58(signed.signature);
  onProgress?.({ phase: "confirming", signature, lastValidBlockHeight: latest.lastValidBlockHeight });
  try {
    await getConnection().sendRawTransaction(signed.serialize(), {
      skipPreflight: false,
      maxRetries: 3,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // A simulation (preflight) rejection means nothing was broadcast: clean failure.
    if (/simulation failed|custom program error|Error Code:/i.test(message) || (error as { logs?: unknown })?.logs)
      throw new Error(programErrorMessage(error) ?? message);
    // Transport errors are ambiguous: the RPC may have accepted the bytes.
    throw new TransactionConfirmationError(message, signature, address);
  }
  try {
    const result = await getConnection().confirmTransaction({ ...latest, signature }, "confirmed");
    if (result.value.err) throw new Error(`Transaction failed: ${JSON.stringify(result.value.err)}`);
  } catch (error) {
    throw new TransactionConfirmationError(
      error instanceof Error ? error.message : "Confirmation failed.",
      signature,
      address,
    );
  }
  onProgress?.({ phase: "confirmed", signature });
  return signature;
}

/* ── Instructions ────────────────────────────────────────────────────── */

const u64 = (amount: bigint) => {
  if (amount <= 0n || amount > 18446744073709551615n)
    throw new Error("Token amount is outside the supported range.");
  return new BN(amount.toString());
};
const index = (i: number) => {
  if (!Number.isInteger(i) || i < 0 || i >= MAX_MILESTONES)
    throw new Error("Invalid milestone index.");
  return i;
};
const bytes32 = (h: string) => [...hashBytes(h)];

/** initialize + fund in one atomic transaction. */
export async function createAndFundAgreement(
  wallet: EscrowWallet,
  input: {
    idHex: string;
    freelancer: PublicKey | string;
    mint: PublicKey | string;
    commitmentHex: string;
    amounts: bigint[];
  },
  onProgress?: TransactionProgress,
) {
  const freelancer = new PublicKey(input.freelancer);
  const mint = new PublicKey(input.mint);
  if (
    !PublicKey.isOnCurve(freelancer.toBytes()) ||
    freelancer.equals(wallet.publicKey) ||
    freelancer.equals(PublicKey.default)
  )
    throw new Error("Use a different freelancer wallet.");
  if (input.amounts.length < 1 || input.amounts.length > MAX_MILESTONES)
    throw new Error("Add between one and eight milestones.");
  const total = input.amounts.reduce((a, b) => a + b, 0n);
  u64(total);
  const mintInfo = await getMint(getConnection(), mint, "confirmed", TOKEN_PROGRAM_ID);
  if (mintInfo.freezeAuthority)
    throw new Error("The test-token mint must not have a freeze authority.");
  if (process.env.NEXT_PUBLIC_TOKEN_MINT && mint.toBase58() !== process.env.NEXT_PUBLIC_TOKEN_MINT)
    throw new Error("Unsupported token mint.");
  if (process.env.NEXT_PUBLIC_TOKEN_DECIMALS && mintInfo.decimals !== Number(process.env.NEXT_PUBLIC_TOKEN_DECIMALS))
    throw new Error("Configured token decimals don’t match the mint.");

  const agreement = deriveAgreementAddress(wallet.publicKey, input.idHex);
  const vault = deriveVaultAddress(agreement);
  const source = getAssociatedTokenAddressSync(mint, wallet.publicKey);
  const sourceAccount = await getAccount(getConnection(), source, "confirmed", TOKEN_PROGRAM_ID).catch(() => null);
  if (!sourceAccount || sourceAccount.amount < total)
    throw new Error("Not enough test tokens to fund every milestone.");

  const p = getProgram();
  const initialize = await p.methods
    .initialize(bytes32(input.idHex), bytes32(input.commitmentHex), input.amounts.map(u64))
    .accountsStrict({
      client: wallet.publicKey,
      freelancer,
      mint,
      agreement,
      vault,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  const fund = await p.methods
    .fund()
    .accountsStrict({
      client: wallet.publicKey,
      agreement,
      mint,
      source,
      vault,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  const signature = await send(wallet, [initialize, fund], agreement.toBase58(), onProgress);
  return { address: agreement.toBase58(), signature };
}

export async function submitMilestone(
  wallet: EscrowWallet,
  address: string,
  milestone: number,
  hashHex: string,
  onProgress?: TransactionProgress,
) {
  const a = await fetchAgreement(address);
  if (a.freelancer !== wallet.publicKey.toBase58())
    throw new Error("Only the freelancer can submit work.");
  const ix = await getProgram()
    .methods.submit(index(milestone), bytes32(hashHex))
    .accountsStrict({ freelancer: wallet.publicKey, agreement: new PublicKey(address) })
    .instruction();
  return send(wallet, [ix], address, onProgress);
}

export async function releaseMilestone(
  wallet: EscrowWallet,
  address: string,
  milestone: number,
  onProgress?: TransactionProgress,
) {
  const a = await fetchAgreement(address);
  if (a.client !== wallet.publicKey.toBase58())
    throw new Error("Only the client can release payment.");
  const agreement = new PublicKey(address);
  const mint = new PublicKey(a.mint);
  const owner = new PublicKey(a.freelancer);
  const destination = getAssociatedTokenAddressSync(mint, owner);
  const ix = await getProgram()
    .methods.release(index(milestone))
    .accountsStrict({
      client: wallet.publicKey,
      agreement,
      mint,
      vault: deriveVaultAddress(agreement),
      destination,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  return send(
    wallet,
    [createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, destination, owner, mint), ix],
    address,
    onProgress,
  );
}

async function partyAction(
  name: "requestRefund" | "withdrawRefundRequest",
  wallet: EscrowWallet,
  address: string,
  onProgress?: TransactionProgress,
) {
  const ix = await getProgram()
    .methods[name]()
    .accountsStrict({ party: wallet.publicKey, agreement: new PublicKey(address) })
    .instruction();
  return send(wallet, [ix], address, onProgress);
}
export const requestRefund = (w: EscrowWallet, a: string, p?: TransactionProgress) =>
  partyAction("requestRefund", w, a, p);
export const withdrawRefundRequest = (w: EscrowWallet, a: string, p?: TransactionProgress) =>
  partyAction("withdrawRefundRequest", w, a, p);

export async function approveRefund(
  wallet: EscrowWallet,
  address: string,
  onProgress?: TransactionProgress,
) {
  const a = await fetchAgreement(address);
  const agreement = new PublicKey(address);
  const mint = new PublicKey(a.mint);
  const owner = new PublicKey(a.client);
  const destination = getAssociatedTokenAddressSync(mint, owner);
  const ix = await getProgram()
    .methods.approveRefund()
    .accountsStrict({
      party: wallet.publicKey,
      agreement,
      mint,
      vault: deriveVaultAddress(agreement),
      destination,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  return send(
    wallet,
    [createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, destination, owner, mint), ix],
    address,
    onProgress,
  );
}

/** Client closes a settled or never-funded agreement; sweeps the vault and reclaims rent. */
export async function closeAgreement(
  wallet: EscrowWallet,
  address: string,
  onProgress?: TransactionProgress,
) {
  const a = await fetchAgreement(address);
  if (a.client !== wallet.publicKey.toBase58())
    throw new Error("Only the client can close this agreement.");
  const agreement = new PublicKey(address);
  const mint = new PublicKey(a.mint);
  const clientToken = getAssociatedTokenAddressSync(mint, wallet.publicKey);
  const ix = await getProgram()
    .methods.close()
    .accountsStrict({
      client: wallet.publicKey,
      agreement,
      mint,
      vault: deriveVaultAddress(agreement),
      clientToken,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  return send(
    wallet,
    [createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, clientToken, wallet.publicKey, mint), ix],
    address,
    onProgress,
  );
}
/** Unfunded agreements are closed by the same instruction. */
export const cancelAgreement = closeAgreement;
