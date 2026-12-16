/** Unit tests for the IDL-based client (no validator needed). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Keypair, PublicKey } from "@solana/web3.js";
import { BN } from "@anchor-lang/core";
import {
  decodeAgreement,
  deriveAgreementAddress,
  deriveVaultAddress,
  getProgram,
  programErrorMessage,
} from "../src/lib/chain";

process.env.NEXT_PUBLIC_ESCROW_PROGRAM_ID = readFileSync("Anchor.toml", "utf8").match(
  /\[programs\.localnet\][^[]*?pact\s*=\s*"([^"]+)"/,
)![1];

const idHex = "01".repeat(32);
function fixture(overrides: Record<string, unknown> = {}) {
  const client = Keypair.generate().publicKey;
  return {
    client,
    raw: {
      client,
      freelancer: Keypair.generate().publicKey,
      mint: Keypair.generate().publicKey,
      id: Array(32).fill(1),
      commitment: Array(32).fill(2),
      totalAmount: new BN(3_000_000),
      releasedAmount: new BN(1_000_000),
      status: { funded: {} },
      bump: 255,
      vaultBump: 254,
      refundRequester: null,
      milestones: [
        { amount: new BN(1_000_000), submitted: true, released: true, submissionHash: Array(32).fill(3) },
        { amount: new BN(2_000_000), submitted: false, released: false, submissionHash: Array(32).fill(0) },
      ],
      ...overrides,
    },
  };
}
const encode = (raw: object) => getProgram().coder.accounts.encode("agreement", raw);

test("decodes an IDL-encoded agreement", async () => {
  const { client, raw } = fixture();
  const address = deriveAgreementAddress(client, idHex).toBase58();
  const a = decodeAgreement(address, await encode(raw));
  assert.equal(a.status, "funded");
  assert.equal(a.totalAmount, 3_000_000n);
  assert.equal(a.releasedAmount, 1_000_000n);
  assert.equal(a.refundRequester, null);
  assert.equal(a.milestones[0].released, true);
  assert.equal(a.milestones[1].submissionHashHex, "00".repeat(32));
});

test("decodes a pending refund requester", async () => {
  const requester = Keypair.generate().publicKey;
  const { client, raw } = fixture({ refundRequester: requester });
  const a = decodeAgreement(deriveAgreementAddress(client, idHex).toBase58(), await encode(raw));
  assert.equal(a.refundRequester, requester.toBase58());
});

test("rejects inconsistent financial state", async () => {
  const { client, raw } = fixture({ releasedAmount: new BN(2_000_000) });
  const address = deriveAgreementAddress(client, idHex).toBase58();
  await assert.rejects(async () => decodeAgreement(address, await encode(raw)), /inconsistent/);
});

test("rejects an account at the wrong address", async () => {
  const { raw } = fixture();
  await assert.rejects(
    async () => decodeAgreement(Keypair.generate().publicKey.toBase58(), await encode(raw)),
    /doesn’t match/,
  );
});

test("rejects a foreign account discriminator", async () => {
  const { client, raw } = fixture();
  const data = await encode(raw);
  data.fill(0, 0, 8);
  assert.throws(() => decodeAgreement(deriveAgreementAddress(client, idHex).toBase58(), data));
});

test("derives PDAs from the documented seeds", () => {
  const client = Keypair.generate().publicKey;
  const programId = getProgram().programId;
  const [agreement] = PublicKey.findProgramAddressSync(
    [Buffer.from("agreement"), client.toBuffer(), Buffer.from(idHex, "hex")],
    programId,
  );
  assert.ok(deriveAgreementAddress(client, idHex).equals(agreement));
  const [vault] = PublicKey.findProgramAddressSync(
    [Buffer.from("vault"), agreement.toBuffer()],
    programId,
  );
  assert.ok(deriveVaultAddress(agreement).equals(vault));
});

test("maps program errors to their IDL messages", () => {
  const err = Object.assign(new Error("Simulation failed"), {
    logs: ["Program log: AnchorError ... Error Code: NotClient. Error Number: 6009."],
  });
  assert.equal(programErrorMessage(err), "Only the client can do this");
  assert.equal(programErrorMessage(new Error("custom program error: 0x1770")), "Client and freelancer must be different wallets");
  assert.equal(programErrorMessage(new Error("unrelated")), null);
});

test("the Devnet genesis guard uses the full genesis hash", async () => {
  const { DEVNET_GENESIS } = await import("../src/lib/chain");
  // A truncated constant made every Devnet transaction fail the guard.
  assert.equal(DEVNET_GENESIS, "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG");
  assert.equal(DEVNET_GENESIS.length, 44);
});
