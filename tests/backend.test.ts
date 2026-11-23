import test from "node:test";
import assert from "node:assert/strict";
import { createPrivateKey, sign } from "node:crypto";
import { Keypair } from "@solana/web3.js";
import {
  agreementMetadataSchema,
  baseUnitsSchema,
  canonicalJson,
  commitmentHash,
  deliverableSchema,
  milestoneSchema,
  tokenAmountToBaseUnits,
} from "../src/lib/validation";
import { requireParty, verifyWalletSignature } from "../src/lib/server/auth";

test("money uses exact token base units and rejects unsafe inputs", () => {
  assert.equal(
    tokenAmountToBaseUnits("9007199254.740993", 6),
    "9007199254740993",
  );
  assert.equal(tokenAmountToBaseUnits("0.000001", 6), "1");
  for (const bad of [
    "0",
    "-1",
    "1e3",
    "0.0000001",
    "NaN",
    " 2",
    "18446744073709551616",
  ])
    assert.throws(() => tokenAmountToBaseUnits(bad, 6));
  for (const bad of ["abc", "", "0", "18446744073709551616"])
    assert.equal(baseUnitsSchema.safeParse(bad).success, false);
});

test("invalid dates and URLs produce validation errors rather than exceptions", () => {
  for (const deadline of ["2026-99-01", "2026-02-30", "not-a-date"])
    assert.equal(
      milestoneSchema.safeParse({ title: "Design", amount: "1", deadline })
        .success,
      false,
    );
  assert.equal(
    milestoneSchema.safeParse({
      title: "Design",
      amount: "1",
      deadline: "2028-02-29",
    }).success,
    true,
  );
  for (const url of ["not-a-url", "javascript:alert(1)", "http://example.com"])
    assert.equal(
      deliverableSchema.safeParse({ milestoneIndex: 0, url, note: "Ready" })
        .success,
      false,
    );
});

test("commitments are deterministic, order-sensitive for milestones, and content-sensitive", async () => {
  assert.equal(
    canonicalJson({ b: 2, a: { z: 1, c: 2 } }),
    '{"a":{"c":2,"z":1},"b":2}',
  );
  assert.equal(
    await commitmentHash({ b: 2, a: 1 }),
    await commitmentHash({ a: 1, b: 2 }),
  );
  assert.notEqual(await commitmentHash([1, 2]), await commitmentHash([2, 1]));
  assert.notEqual(
    await commitmentHash({ note: "Ready" }),
    await commitmentHash({ note: "Changed" }),
  );
});

test("metadata rejects same parties and u64 overflow across milestones", () => {
  const client = Keypair.generate().publicKey.toBase58();
  const freelancer = Keypair.generate().publicKey.toBase58();
  const metadata = {
    version: 1,
    title: "Project",
    description: "A useful project description",
    client,
    freelancer,
    mint: Keypair.generate().publicKey.toBase58(),
    milestones: [{ title: "Work", amount: "1" }],
  };
  assert.equal(agreementMetadataSchema.safeParse(metadata).success, true);
  assert.equal(
    agreementMetadataSchema.safeParse({ ...metadata, freelancer: client })
      .success,
    false,
  );
  assert.equal(
    agreementMetadataSchema.safeParse({
      ...metadata,
      milestones: [
        { title: "Work", amount: "18446744073709551615" },
        { title: "More", amount: "1" },
      ],
    }).success,
    false,
  );
});

test("wallet authentication verifies Ed25519 ownership and exact challenge contents", () => {
  const keypair = Keypair.generate();
  const privateKey = createPrivateKey({
    key: Buffer.concat([
      Buffer.from("302e020100300506032b657004220420", "hex"),
      Buffer.from(keypair.secretKey.slice(0, 32)),
    ]),
    format: "der",
    type: "pkcs8",
  });
  const message = "Pact sign-in\nNonce: unique\nOrigin: http://localhost:3000";
  const signature = sign(null, Buffer.from(message), privateKey).toString(
    "base64",
  );
  assert.equal(
    verifyWalletSignature(keypair.publicKey.toBase58(), message, signature),
    true,
  );
  assert.equal(
    verifyWalletSignature(
      keypair.publicKey.toBase58(),
      `${message} changed`,
      signature,
    ),
    false,
  );
  assert.equal(
    verifyWalletSignature(
      Keypair.generate().publicKey.toBase58(),
      message,
      signature,
    ),
    false,
  );
  assert.equal(
    verifyWalletSignature(keypair.publicKey.toBase58(), message, "bad"),
    false,
  );
});

test("metadata authorization excludes third parties", () => {
  assert.doesNotThrow(() =>
    requireParty("client", { client: "client", freelancer: "freelancer" }),
  );
  assert.doesNotThrow(() =>
    requireParty("freelancer", { client: "client", freelancer: "freelancer" }),
  );
  assert.throws(() =>
    requireParty("stranger", { client: "client", freelancer: "freelancer" }),
  );
});
