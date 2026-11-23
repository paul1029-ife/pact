/**
 * `anchor test` suite. Runs against the local validator Anchor starts, using
 * fresh throwaway keypairs and a freshly created freeze-less test mint.
 *
 * Happy paths go through the app's own IDL client (src/lib/chain.ts).
 * Failure cases send raw instructions built from the IDL so they hit the
 * program directly, bypassing client-side guards.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createMint,
  getAccount,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  transfer,
} from "@solana/spl-token";
import { BN } from "@anchor-lang/core";

// Configure the app client for the local validator before importing it.
const RPC = process.env.ANCHOR_PROVIDER_URL || "http://127.0.0.1:8899";
Object.assign(process.env, {
  NODE_ENV: "test",
  PACT_ALLOW_LOCAL_VALIDATOR: "1",
  NEXT_PUBLIC_SOLANA_RPC_URL: RPC,
  NEXT_PUBLIC_ESCROW_PROGRAM_ID:
    process.env.NEXT_PUBLIC_ESCROW_PROGRAM_ID ||
    readFileSync("Anchor.toml", "utf8").match(/\[programs\.localnet\][^[]*?pact\s*=\s*"([^"]+)"/)![1],
});
delete process.env.NEXT_PUBLIC_TOKEN_MINT;
delete process.env.NEXT_PUBLIC_TOKEN_DECIMALS;

import {
  approveRefund,
  closeAgreement,
  createAndFundAgreement,
  deriveAgreementAddress,
  deriveVaultAddress,
  fetchAgreement,
  getProgram,
  releaseMilestone,
  requestRefund,
  submitMilestone,
  withdrawRefundRequest,
} from "../src/lib/chain";

const connection = new Connection(RPC, "confirmed");
const program = getProgram();
const TOKEN = 1_000_000n; // 1 token at 6 decimals

const client = Keypair.generate();
const freelancer = Keypair.generate();
const outsider = Keypair.generate();
let mint: PublicKey;
let frozenMint: PublicKey;
const ata = {} as Record<"client" | "freelancer" | "outsider", PublicKey>;

const wallet = (kp: Keypair) => ({
  publicKey: kp.publicKey,
  signTransaction: async <T extends Transaction>(tx: T) => {
    tx.partialSign(kp);
    return tx;
  },
});
const hex32 = () => randomBytes(32).toString("hex");
const bytes = (h: string) => [...Buffer.from(h, "hex")];
const balance = async (account: PublicKey) =>
  (await getAccount(connection, account, "confirmed")).amount;

async function sendIx(ixs: TransactionInstruction[], ...signers: Keypair[]) {
  return sendAndConfirmTransaction(connection, new Transaction().add(...ixs), signers, {
    commitment: "confirmed",
  });
}
/** Assert a transaction is rejected with a specific Anchor error name. */
async function rejects(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (e: unknown) => {
    const err = e as { message?: string; logs?: string[]; transactionLogs?: string[] };
    const text = [err.message, ...(err.logs ?? err.transactionLogs ?? [])].join("\n");
    assert.match(text, new RegExp(`Error Code: ${code}\\b|${code}`), text);
    return true;
  });
}
async function airdrop(to: PublicKey) {
  const sig = await connection.requestAirdrop(to, 10 * LAMPORTS_PER_SOL);
  await connection.confirmTransaction(sig, "confirmed");
}
async function fundedAgreement(amounts = [1n * TOKEN, 2n * TOKEN]) {
  const { address } = await createAndFundAgreement(wallet(client), {
    idHex: hex32(),
    freelancer: freelancer.publicKey,
    mint,
    commitmentHex: hex32(),
    amounts,
  });
  return new PublicKey(address);
}
function initializeIx(opts: {
  payer?: Keypair;
  freelancer?: PublicKey;
  mint?: PublicKey;
  amounts?: bigint[];
  commitment?: string;
  id?: string;
}) {
  const payer = opts.payer ?? client;
  const id = opts.id ?? hex32();
  const agreement = deriveAgreementAddress(payer.publicKey, id);
  return {
    agreement,
    ix: program.methods
      .initialize(
        bytes(id),
        bytes(opts.commitment ?? hex32()),
        (opts.amounts ?? [TOKEN]).map((a) => new BN(a.toString())),
      )
      .accountsStrict({
        client: payer.publicKey,
        freelancer: opts.freelancer ?? freelancer.publicKey,
        mint: opts.mint ?? mint,
        agreement,
        vault: deriveVaultAddress(agreement),
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction(),
  };
}

before(async () => {
  await Promise.all([client, freelancer, outsider].map((k) => airdrop(k.publicKey)));
  mint = await createMint(connection, client, client.publicKey, null, 6);
  frozenMint = await createMint(connection, client, client.publicKey, client.publicKey, 6);
  for (const [name, kp] of Object.entries({ client, freelancer, outsider })) {
    ata[name as keyof typeof ata] = (
      await getOrCreateAssociatedTokenAccount(connection, client, mint, kp.publicKey)
    ).address;
  }
  await mintTo(connection, client, mint, ata.client, client, 1_000n * TOKEN);
  await mintTo(connection, client, mint, ata.outsider, client, 10n * TOKEN);
});
after(() => {
  // Keep the event loop from hanging on the RPC websocket.
  setTimeout(() => process.exit(process.exitCode ?? 0), 100).unref();
});

describe("initialize", () => {
  test("creates the agreement and vault PDAs with the documented seeds", async () => {
    const address = await fundedAgreement([TOKEN, 2n * TOKEN, 3n * TOKEN]);
    const a = await fetchAgreement(address.toBase58());
    assert.equal(a.client, client.publicKey.toBase58());
    assert.equal(a.freelancer, freelancer.publicKey.toBase58());
    assert.equal(a.status, "funded");
    assert.equal(a.totalAmount, 6n * TOKEN);
    assert.equal(a.vaultBalance, 6n * TOKEN);
    assert.equal(a.milestones.length, 3);
    const [pda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agreement"), client.publicKey.toBuffer(), Buffer.from(a.idHex, "hex")],
      program.programId,
    );
    assert.ok(pda.equals(address));
  });
  test("rejects client == freelancer", async () => {
    const { ix } = initializeIx({ freelancer: client.publicKey });
    await rejects(sendIx([await ix], client), "SameParty");
  });
  test("rejects a zero milestone amount", async () => {
    const { ix } = initializeIx({ amounts: [TOKEN, 0n] });
    await rejects(sendIx([await ix], client), "ZeroAmount");
  });
  test("rejects more than eight milestones", async () => {
    const { ix } = initializeIx({ amounts: Array(9).fill(TOKEN) });
    await rejects(sendIx([await ix], client), "InvalidMilestoneCount");
  });
  test("rejects an all-zero commitment", async () => {
    const { ix } = initializeIx({ commitment: "00".repeat(32) });
    await rejects(sendIx([await ix], client), "InvalidCommitment");
  });
  test("rejects a mint with a freeze authority", async () => {
    const { ix } = initializeIx({ mint: frozenMint });
    await rejects(sendIx([await ix], client), "FreezeAuthority");
  });
});

describe("fund", () => {
  test("only the recorded client can fund, and only once", async () => {
    const { ix, agreement } = initializeIx({ amounts: [2n * TOKEN] });
    await sendIx([await ix], client);
    const fund = (signer: Keypair, source: PublicKey) =>
      program.methods
        .fund()
        .accountsStrict({
          client: signer.publicKey,
          agreement,
          mint,
          source,
          vault: deriveVaultAddress(agreement),
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .instruction();
    await rejects(sendIx([await fund(outsider, ata.outsider)], outsider), "NotClient");
    await sendIx([await fund(client, ata.client)], client);
    assert.equal(await balance(deriveVaultAddress(agreement)), 2n * TOKEN);
    await rejects(sendIx([await fund(client, ata.client)], client), "AlreadyFunded");
  });
});

describe("submit", () => {
  test("only the freelancer, once per milestone, within range", async () => {
    const address = await fundedAgreement();
    const submit = (signer: Keypair, index: number, hash = hex32()) =>
      program.methods
        .submit(index, bytes(hash))
        .accountsStrict({ freelancer: signer.publicKey, agreement: address })
        .instruction();
    await rejects(sendIx([await submit(outsider, 0)], outsider), "NotFreelancer");
    await rejects(sendIx([await submit(freelancer, 7)], freelancer), "MilestoneOutOfRange");
    await rejects(sendIx([await submit(freelancer, 0, "00".repeat(32))], freelancer), "InvalidCommitment");
    await submitMilestone(wallet(freelancer), address.toBase58(), 0, hex32());
    assert.equal((await fetchAgreement(address.toBase58())).milestones[0].submitted, true);
    await rejects(sendIx([await submit(freelancer, 0)], freelancer), "AlreadySubmitted");
  });
});

describe("release", () => {
  test("pays the freelancer per milestone, completes, and blocks misuse", async () => {
    const address = await fundedAgreement();
    const vault = deriveVaultAddress(address);
    const release = (signer: Keypair, index: number, destination = ata.freelancer) =>
      program.methods
        .release(index)
        .accountsStrict({
          client: signer.publicKey,
          agreement: address,
          mint,
          vault,
          destination,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .instruction();
    await rejects(sendIx([await release(client, 0)], client), "NotSubmitted");
    await submitMilestone(wallet(freelancer), address.toBase58(), 0, hex32());
    await rejects(sendIx([await release(freelancer, 0)], freelancer), "NotClient");
    await rejects(sendIx([await release(client, 0, ata.client)], client), "WrongDestination");

    const before = await balance(ata.freelancer);
    await releaseMilestone(wallet(client), address.toBase58(), 0);
    assert.equal((await balance(ata.freelancer)) - before, TOKEN);
    assert.equal(await balance(vault), 2n * TOKEN);
    await rejects(sendIx([await release(client, 0)], client), "AlreadyReleased");

    await submitMilestone(wallet(freelancer), address.toBase58(), 1, hex32());
    await releaseMilestone(wallet(client), address.toBase58(), 1);
    const done = await fetchAgreement(address.toBase58());
    assert.equal(done.status, "completed");
    assert.equal(done.releasedAmount, 3n * TOKEN);
    assert.equal(done.vaultBalance, 0n);
  });
});

describe("refunds", () => {
  test("need both parties and pause the agreement while pending", async () => {
    const address = await fundedAgreement([TOKEN, 4n * TOKEN]);
    const id = address.toBase58();
    const party = (name: "requestRefund" | "withdrawRefundRequest", signer: Keypair) =>
      program.methods[name]()
        .accountsStrict({ party: signer.publicKey, agreement: address })
        .instruction();
    const approve = (signer: Keypair, destination = ata.client) =>
      program.methods
        .approveRefund()
        .accountsStrict({
          party: signer.publicKey,
          agreement: address,
          mint,
          vault: deriveVaultAddress(address),
          destination,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .instruction();

    // Pay milestone 0 first so the refund covers only the remainder.
    await submitMilestone(wallet(freelancer), id, 0, hex32());
    await releaseMilestone(wallet(client), id, 0);

    await rejects(sendIx([await party("requestRefund", outsider)], outsider), "NotParty");
    await rejects(sendIx([await approve(freelancer)], freelancer), "NoRefundRequest");
    await rejects(sendIx([await party("withdrawRefundRequest", client)], client), "NoRefundRequest");

    await requestRefund(wallet(client), id);
    assert.equal((await fetchAgreement(id)).refundRequester, client.publicKey.toBase58());
    await rejects(sendIx([await party("requestRefund", freelancer)], freelancer), "RefundPending");
    const submit = program.methods
      .submit(1, bytes(hex32()))
      .accountsStrict({ freelancer: freelancer.publicKey, agreement: address })
      .instruction();
    await rejects(sendIx([await submit], freelancer), "RefundPending");
    await rejects(sendIx([await party("withdrawRefundRequest", freelancer)], freelancer), "NotRefundRequester");
    await rejects(sendIx([await approve(client)], client), "CannotApproveOwnRequest");
    await rejects(sendIx([await approve(outsider)], outsider), "NotParty");

    await withdrawRefundRequest(wallet(client), id);
    assert.equal((await fetchAgreement(id)).refundRequester, null);

    await requestRefund(wallet(freelancer), id);
    await rejects(sendIx([await approve(client, ata.freelancer)], client), "WrongDestination");
    const before = await balance(ata.client);
    await approveRefund(wallet(client), id);
    assert.equal((await balance(ata.client)) - before, 4n * TOKEN);
    const settled = await fetchAgreement(id);
    assert.equal(settled.status, "refunded");
    assert.equal(settled.vaultBalance, 0n);
    await rejects(sendIx([await party("requestRefund", client)], client), "NotFunded");
  });
});

describe("close", () => {
  const closeIx = (signer: Keypair, agreement: PublicKey, clientToken: PublicKey) =>
    program.methods
      .close()
      .accountsStrict({
        client: signer.publicKey,
        agreement,
        mint,
        vault: deriveVaultAddress(agreement),
        clientToken,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();

  test("refuses while funds are still in play", async () => {
    const address = await fundedAgreement();
    await rejects(sendIx([await closeIx(client, address, ata.client)], client), "NotClosable");
  });
  test("only the client can close", async () => {
    const { ix, agreement } = initializeIx({});
    await sendIx([await ix], client);
    await rejects(sendIx([await closeIx(freelancer, agreement, ata.freelancer)], freelancer), "NotClient");
  });
  test("cancels an unfunded agreement and returns rent", async () => {
    const { ix, agreement } = initializeIx({});
    await sendIx([await ix], client);
    const lamportsBefore = await connection.getBalance(client.publicKey, "confirmed");
    await closeAgreement(wallet(client), agreement.toBase58());
    assert.equal(await connection.getAccountInfo(agreement, "confirmed"), null);
    assert.equal(await connection.getAccountInfo(deriveVaultAddress(agreement), "confirmed"), null);
    assert.ok((await connection.getBalance(client.publicKey, "confirmed")) > lamportsBefore);
  });
  test("closes a completed agreement and sweeps stray vault tokens to the client", async () => {
    const address = await fundedAgreement([TOKEN]);
    await submitMilestone(wallet(freelancer), address.toBase58(), 0, hex32());
    await releaseMilestone(wallet(client), address.toBase58(), 0);
    // Someone sends unsolicited tokens straight to the vault.
    await transfer(connection, outsider, ata.outsider, deriveVaultAddress(address), outsider, 5n * TOKEN);
    const before = await balance(ata.client);
    await closeAgreement(wallet(client), address.toBase58());
    assert.equal((await balance(ata.client)) - before, 5n * TOKEN);
    assert.equal(await connection.getAccountInfo(address, "confirmed"), null);
  });
});
