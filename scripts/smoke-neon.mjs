#!/usr/bin/env node
// End-to-end smoke test for the Neon services against a running Pact server.
//   npm run build && npm run start      (APP_URL must match BASE)
//   node --env-file=.env.local scripts/smoke-neon.mjs
//
// Postgres: wallet challenge/session rows, nonce single-use, AccountWallet links.
// Neon Auth: sign-up, session, protected /account, sign-out, sign-in, bad password.
// Creates two throwaway users (smoke+<random>@example.com) and one random wallet;
// removes the wallet links it created. Users remain in neon_auth (no admin API used).
import { createPrivateKey, randomBytes, sign } from "node:crypto";
import { Keypair } from "@solana/web3.js";
import { PrismaClient } from "@prisma/client";

const BASE = process.env.SMOKE_BASE_URL || process.env.APP_URL || "http://127.0.0.1:3000";
const ORIGIN = new URL(BASE).origin;
let passed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) {
    console.error(`✖ ${name}${detail ? ` — ${detail}` : ""}`);
    process.exitCode = 1;
    throw new Error(`Smoke test failed: ${name}`);
  }
  passed++;
  console.log(`✔ ${name}${detail ? ` — ${detail}` : ""}`);
};

/** Minimal cookie jar per simulated browser. */
function browser() {
  const jar = new Map();
  return {
    jar,
    async fetch(path, { method = "GET", body, headers = {} } = {}) {
      const res = await fetch(new URL(path, BASE), {
        method,
        redirect: "manual",
        headers: {
          Origin: ORIGIN,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      for (const c of res.headers.getSetCookie()) {
        const [pair, ...attrs] = c.split(";");
        const i = pair.indexOf("=");
        const name = pair.slice(0, i).trim();
        const value = pair.slice(i + 1);
        const expired = attrs.some((a) => /max-age=0\b/i.test(a) || /expires=thu, 01 jan 1970/i.test(a));
        if (expired || value === "") jar.delete(name);
        else jar.set(name, value);
      }
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {}
      return { status: res.status, json, text, location: res.headers.get("location") };
    },
  };
}

/** Sign a UTF-8 message with a Solana keypair (Ed25519), base64 — like a wallet's signMessage. */
function signMessage(keypair, message) {
  const seed = Buffer.from(keypair.secretKey.subarray(0, 32));
  const key = createPrivateKey({
    key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), seed]),
    format: "der",
    type: "pkcs8",
  });
  return sign(null, Buffer.from(message, "utf8"), key).toString("base64");
}

async function walletSignIn(b, keypair) {
  const wallet = keypair.publicKey.toBase58();
  const challenge = await b.fetch("/api/wallet/challenge", { method: "POST", body: { wallet } });
  const challengeCookie = b.jar.get("pact_challenge");
  check("wallet challenge stored in Postgres", challenge.status === 200 && !!challenge.json?.nonce, `HTTP ${challenge.status}`);
  const signature = signMessage(keypair, challenge.json.message);
  const verify = await b.fetch("/api/wallet/verify", { method: "POST", body: { nonce: challenge.json.nonce, signature } });
  check("wallet signature verified, session created", verify.status === 200 && verify.json?.wallet === wallet, `HTTP ${verify.status}`);
  return { challenge: challenge.json, signature, challengeCookie };
}

const db = new PrismaClient();
const tag = randomBytes(4).toString("hex");
const userA = { email: `smoke+${tag}a@example.com`, password: `Pact-${tag}-pw-A1!`, name: "Smoke A" };
const userB = { email: `smoke+${tag}b@example.com`, password: `Pact-${tag}-pw-B1!`, name: "Smoke B" };
const keypair = Keypair.generate();
const wallet = keypair.publicKey.toBase58();

try {
  console.log(`Target ${BASE}\n── Postgres (Prisma → Neon pooled endpoint) ──`);
  const health = await fetch(new URL("/api/health", BASE)).then((r) => r.json());
  check("health reports database configured", health?.configuration?.database === true, JSON.stringify(health.configuration));

  const a = browser();
  const { challenge, signature, challengeCookie } = await walletSignIn(a, keypair);
  const session = await a.fetch("/api/wallet/session");
  check("wallet session read back from Postgres", session.json?.wallet === wallet);
  // Replay with the original challenge cookie: only the consumed DB row can stop it.
  const replay = await a.fetch("/api/wallet/verify", {
    method: "POST",
    body: { nonce: challenge.nonce, signature },
    headers: { Cookie: `pact_challenge=${challengeCookie}` },
  });
  check(
    "challenge nonce is single-use in Postgres (replay rejected)",
    replay.status === 401 && replay.json?.code === "INVALID_SIGNATURE",
    `HTTP ${replay.status} ${replay.json?.code ?? ""}`,
  );

  console.log("── Neon Auth (Managed Better Auth via /api/auth/[...path]) ──");
  const anon = browser();
  const protectedPage = await anon.fetch("/account");
  check("signed-out /account redirects to sign-in", [302, 307, 308].includes(protectedPage.status) && /\/auth\/sign-in/.test(protectedPage.location ?? ""), `${protectedPage.status} → ${protectedPage.location}`);
  const anonApi = await anon.fetch("/api/account/wallets");
  check("signed-out account API is denied", anonApi.status === 401, `HTTP ${anonApi.status}`);

  const signUp = await a.fetch("/api/auth/sign-up/email", { method: "POST", body: userA });
  check("sign-up creates a user", signUp.status === 200 && signUp.json?.user?.email === userA.email, `HTTP ${signUp.status} ${signUp.json?.message ?? ""}`);
  const me = await a.fetch("/api/auth/get-session");
  check("session resolves to the new user", me.json?.user?.email === userA.email);
  const account = await a.fetch("/account");
  check("/account renders for the signed-in user", account.status === 200 && account.text.includes(userA.email), `HTTP ${account.status}`);

  console.log("── Postgres + Auth together (AccountWallet) ──");
  const link = await a.fetch("/api/account/wallets", { method: "POST" });
  check("wallet linked to account (needs both sessions)", link.status === 201 && link.json?.wallet === wallet, `HTTP ${link.status} ${link.json?.code ?? ""}`);
  const list = await a.fetch("/api/account/wallets");
  check("linked wallet listed for the account", list.json?.wallets?.some((w) => w.wallet === wallet));
  const row = await db.accountWallet.findUnique({ where: { wallet } });
  const neonUser = await db.$queryRaw`SELECT id, email FROM neon_auth."user" WHERE email = ${userA.email}`;
  check("row is in Postgres and points at the neon_auth user", !!row && neonUser.length === 1 && row.userId === neonUser[0].id, `userId ${row?.userId}`);

  const b = browser();
  const signUpB = await b.fetch("/api/auth/sign-up/email", { method: "POST", body: userB });
  check("second user signs up", signUpB.status === 200);
  const noWalletSession = await b.fetch("/api/account/wallets", { method: "POST" });
  check("linking without a wallet signature is denied", noWalletSession.status === 401, `HTTP ${noWalletSession.status} ${noWalletSession.json?.code ?? ""}`);
  await walletSignIn(b, keypair);
  const stolen = await b.fetch("/api/account/wallets", { method: "POST" });
  check("a wallet can't be linked to two accounts", stolen.status === 409, `HTTP ${stolen.status} ${stolen.json?.code ?? ""}`);

  console.log("── Sign-out / sign-in ──");
  const out = await a.fetch("/api/auth/sign-out", { method: "POST", body: {} });
  check("sign-out succeeds", out.status === 200, `HTTP ${out.status}`);
  const after = await a.fetch("/api/auth/get-session");
  check("session cleared after sign-out", !after.json?.user);
  const bounced = await a.fetch("/account");
  check("/account redirects again after sign-out", [302, 307, 308].includes(bounced.status));
  const wrong = await a.fetch("/api/auth/sign-in/email", { method: "POST", body: { email: userA.email, password: "wrong-password-123" } });
  check("wrong password is rejected", wrong.status === 401, `HTTP ${wrong.status} ${wrong.json?.code ?? ""}`);
  const back = await a.fetch("/api/auth/sign-in/email", { method: "POST", body: { email: userA.email, password: userA.password } });
  check("sign-in with the right password", back.status === 200 && back.json?.user?.email === userA.email, `HTTP ${back.status}`);
  const restored = await a.fetch("/api/account/wallets");
  check("signed back in, linked wallet still there", restored.json?.wallets?.some((w) => w.wallet === wallet));

  const unlink = await a.fetch("/api/account/wallets", { method: "DELETE", body: { wallet } });
  check("cleanup: wallet unlinked", unlink.status === 200);
  console.log(`\n${passed} checks passed.`);
} catch (e) {
  if (!process.exitCode) {
    console.error(e);
    process.exitCode = 1;
  }
} finally {
  await db.accountWallet.deleteMany({ where: { wallet } }).catch(() => {});
  await db.$disconnect();
}
