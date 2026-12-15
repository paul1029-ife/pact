#!/usr/bin/env node
/**
 * Records the Payout Risk demo by driving headless Chrome over the DevTools
 * protocol (no extra dependencies) and capturing screencast frames.
 *
 *   npm run build && npm run start          # production server on :3000
 *   node scripts/demo/record.mjs            # writes demo-output/frames + timeline.json
 *   swift scripts/demo/encode.swift demo-output   # → demo-output/pact-payout-risk-demo.mp4
 *
 * Each scene lasts as long as its narration in docs/demo/scenes.json
 * (or demo-output/durations.json, written from real audio, when present).
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(new URL("../..", import.meta.url).pathname);
const OUT = join(ROOT, "demo-output");
const FRAMES = join(OUT, "frames");
const BASE = process.env.DEMO_BASE_URL || "http://127.0.0.1:3000";
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const W = 1920;
const H = 1080;
const FPS = 30;
const PORT = 9333;
const DEMO_WALLET = "11111111111111111111111111111111"; // System Program: public, holds stray tokens

const scenes = JSON.parse(readFileSync(join(ROOT, "docs/demo/scenes.json"), "utf8"));
const durOverride = existsSync(join(OUT, "durations.json"))
  ? JSON.parse(readFileSync(join(OUT, "durations.json"), "utf8"))
  : {};
const duration = (id) => durOverride[id] ?? scenes.find((s) => s.id === id).seconds;

rmSync(FRAMES, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });

/* ── Chrome + CDP ─────────────────────────────────────────────────── */
const profile = join(OUT, "chrome-profile");
rmSync(profile, { recursive: true, force: true });
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    `--window-size=${W},${H}`,
    "--hide-scrollbars",
    "--mute-audio",
    "--no-first-run",
    "--no-default-browser-check",
    "--force-device-scale-factor=1",
    "about:blank",
  ],
  { stdio: "ignore" },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let version;
for (let i = 0; i < 50 && !version; i++) {
  await sleep(200);
  version = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => null);
}
const pageTarget = version?.find((t) => t.type === "page");
if (!pageTarget) throw new Error("Chrome did not start.");
const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));

let seq = 0;
const pending = new Map();
const listeners = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve: ok, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else ok(msg.result);
  } else if (msg.method) listeners.get(msg.method)?.forEach((fn) => fn(msg.params));
};
const send = (method, params = {}) =>
  new Promise((ok, reject) => {
    const id = ++seq;
    pending.set(id, { resolve: ok, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const on = (method, fn) => listeners.set(method, [...(listeners.get(method) ?? []), fn]);

/* ── In-page helpers: fake cursor, smooth scroll, typing ──────────── */
const HELPERS = `
(() => {
  if (window.__demo) return;
  const ensure = () => {
    if (document.getElementById('demo-cursor')) return;
    const c = document.createElement('div');
    c.id = 'demo-cursor';
    c.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M4 2l16 9.5-7 1.5-3.5 6.5z" fill="#f5f6fa" stroke="#07080c" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: 2147483647, pointerEvents: 'none',
      transform: 'translate(' + (window.__cx ?? ${W * 0.62}) + 'px,' + (window.__cy ?? ${H * 0.7}) + 'px)',
      transition: 'transform 700ms cubic-bezier(0.22,1,0.36,1)', filter: 'drop-shadow(0 2px 6px rgba(0,0,0,.6))' });
    document.body.appendChild(c);
  };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const find = (sel, text) => {
    const els = [...document.querySelectorAll(sel)];
    return text ? els.find((e) => e.textContent.replace(/\\s+/g, ' ').trim().includes(text)) : els[0];
  };
  window.__demo = {
    ensure,
    find,
    async move(sel, text, dx = 0, dy = 0) {
      ensure();
      let el = find(sel, text);
      for (let i = 0; !el && i < 40; i++) { await new Promise((r) => setTimeout(r, 200)); el = find(sel, text); }
      if (!el) throw new Error('not found: ' + sel + ' ' + (text || ''));
      const r = el.getBoundingClientRect();
      window.__cx = r.left + Math.min(r.width / 2, 90) + dx;
      window.__cy = r.top + r.height / 2 + dy;
      document.getElementById('demo-cursor').style.transform = 'translate(' + window.__cx + 'px,' + window.__cy + 'px)';
      await new Promise((r) => setTimeout(r, 750));
      return el;
    },
    async click(sel, text) {
      const el = await this.move(sel, text);
      const ring = document.createElement('div');
      Object.assign(ring.style, { position: 'fixed', left: (window.__cx - 18) + 'px', top: (window.__cy - 18) + 'px', width: '36px',
        height: '36px', borderRadius: '50%', border: '2px solid #a68aff', zIndex: 2147483646, pointerEvents: 'none',
        transition: 'transform 450ms ease-out, opacity 450ms ease-out' });
      document.body.appendChild(ring);
      requestAnimationFrame(() => { ring.style.transform = 'scale(1.8)'; ring.style.opacity = '0'; });
      setTimeout(() => ring.remove(), 500);
      el.focus?.();
      el.click();
      return true;
    },
    async type(sel, value, perChar = 70, clear = true) {
      const el = await this.click(sel) && find(sel);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      let v = clear ? '' : el.value;
      if (clear) { setter.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); }
      for (const ch of value) {
        v += ch; setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => setTimeout(r, perChar));
      }
      return true;
    },
    async scroll(sel, text, offset = 96, ms = 1100) {
      const el = find(sel, text);
      const to = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
      const from = window.scrollY;
      const t0 = performance.now();
      await new Promise((done) => {
        const step = (now) => {
          const p = Math.min(1, (now - t0) / ms);
          window.scrollTo(0, from + (to - from) * ease(p));
          p < 1 ? requestAnimationFrame(step) : done();
        };
        requestAnimationFrame(step);
      });
      return true;
    },
  };
  if (document.readyState !== 'loading') ensure(); else addEventListener('DOMContentLoaded', ensure);
})();
`;

const js = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || "page error");
  return r.result.value;
};
const demo = (call) => js(`${HELPERS}\nPromise.resolve(window.__demo.${call}).then(() => true)`);

/* ── Screencast capture ───────────────────────────────────────────── */
const frames = [];
on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  const file = `f_${String(frames.length).padStart(6, "0")}.jpg`;
  writeFileSync(join(FRAMES, file), Buffer.from(data, "base64"));
  frames.push({ t: metadata.timestamp, file });
  send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
await send("Page.addScriptToEvaluateOnNewDocument", { source: HELPERS });

async function go(url) {
  const loaded = new Promise((r) => on("Page.loadEventFired", r));
  await send("Page.navigate", { url });
  await Promise.race([loaded, sleep(15000)]);
  await sleep(900);
  await demo("ensure()");
}

const marks = [];
/** Runs one scene: `steps` are [secondsIntoScene, asyncAction] pairs. */
async function scene(id, steps = []) {
  const start = Date.now() / 1000;
  marks.push({ id, start, seconds: duration(id) });
  for (const [at, action] of steps) {
    const wait = start + at - Date.now() / 1000;
    if (wait > 0) await sleep(wait * 1000);
    await action().catch((e) => console.warn(`  [${id}] step at ${at}s: ${e.message}`));
  }
  const rest = start + duration(id) - Date.now() / 1000;
  if (rest > 0) await sleep(rest * 1000);
  console.log(`✔ ${id} (${duration(id)}s)`);
}

/** Title/closing cards, built on the app's own origin so its images load. */
const CARD_CSS = `html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#07080c;color:#f5f6fa;
  font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif}
  .kb{position:absolute;inset:0;animation:kb 18s ease-out forwards}
  @keyframes kb{from{transform:scale(1)}to{transform:scale(1.045)}}
  #demo-cursor{display:none!important}`;
async function goCard(body) {
  await go(`${BASE}/brand/pact-banner.png`);
  await js(`document.documentElement.innerHTML = ${JSON.stringify(`<head><style>${CARD_CSS}</style></head><body>${body}</body>`)};
    Promise.all([
      ...[...document.images].map((i) => i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r; })),
      ...[...document.querySelectorAll('iframe')].map((f) => new Promise((r) => { f.onload = r; setTimeout(r, 6000); })),
    ]).then(() => true)`);
  await sleep(400);
}

await send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: W, maxHeight: H, everyNthFrame: 1 });

/* ── The scenes (timings follow the narration) ────────────────────── */
await go(`${BASE}/`);
await scene("1-hook", [
  [2.5, () => demo(`move('.escrow-card .insight-title', '', 160)`)],
  [8, () => demo(`move('.escrow-card .embed-rows li', 'SOL', 300)`)],
  [11, () => demo(`move('.escrow-card .embed-rows li', 'USDC', 300)`)],
  [14, () => demo(`move('a', 'See payout risk')`)],
]);

await go(`${BASE}/insights?days=30&amount=3000`);
await scene("2-headline", [
  [2, () => demo(`move('.page-head h1')`)],
  [7, () => demo(`move('.insights-controls .segmented button', '30 days')`)],
  [13, () => demo(`move('#headline', '', 260)`)],
  [20, () => demo(`move('.insight-headline p', '', 120)`)],
  [27, () => demo(`move('.insight-headline p', '', 420, 12)`)],
]);

await scene("3-controls", [
  [0.5, () => demo(`click('.insights-controls .segmented button', '7 days')`)],
  [3.5, () => demo(`click('.insights-controls .segmented button', '90 days')`)],
  [6.5, () => demo(`click('.insights-controls .segmented button', '30 days')`)],
  [8.2, () => demo(`type('.insights-amount input', '5000', 110)`)],
  [11.5, () => demo(`scroll('#ranges-heading', '', 120)`)],
  [13, () => demo(`move('.risk-table tbody tr', 'SOL', 860)`)],
]);

await scene("4-table", [
  [1, () => demo(`move('.risk-table tbody tr', 'USDC', 420)`)],
  [5, () => demo(`move('.risk-table tbody tr', 'USDT', 420)`)],
  [8, () => demo(`move('.risk-table tbody tr', 'JUP', 520)`)],
  [10.5, () => demo(`move('.risk-table tbody tr', 'SOL', 520)`)],
  [12.5, () => demo(`move('.risk-table tbody tr', 'BONK', 520)`)],
  [15.5, () => demo(`move('.risk-table thead th', 'Worst window')`)],
  [17.5, () => demo(`move('.risk-table tbody tr', 'USDG', 1340)`)],
]);

await scene("5-peg-liquidity", [
  [0.5, () => demo(`scroll('#peg-heading', '', 110)`)],
  [3.5, () => demo(`move('#peg-heading')`)],
  [6, () => demo(`move('#liq-heading')`)],
  [9, () => demo(`move('.kv-list li', 'USDG', 300)`)],
  [12.5, () => demo(`move('.kv-list li', 'So11', 420)`)],
  [15.5, () => demo(`move('.kv-list li', 'EPjF', 420)`)],
]);

await scene("6-wallet", [
  [0.5, () => demo(`scroll('#wallet-heading', '', 110)`)],
  [2.5, () => demo(`type('.wallet-check input', '${DEMO_WALLET}', 45)`)],
  [5.5, () => demo(`click('.wallet-check button', 'Check')`)],
  [9, () => demo(`move('.balance-card', 'In volatile')`)],
  [12, () => demo(`move('.balance-card', 'Worst 1 in 20')`)],
  [14.5, () => demo(`scroll('.balance-card', 'Tracked value', 300, 900)`)],
]);

const SHARE_CARD = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;
    background:radial-gradient(circle at 80% 10%,rgba(139,99,255,.22),transparent 55%),#07080c">
    <div style="font-size:24px;color:#a3a9bd">How a Payout Risk link looks when shared</div>
    <img src="${BASE}/api/insights/og?days=30" style="width:1200px;border-radius:20px;border:1px solid #2e3446;box-shadow:0 30px 90px rgba(0,0,0,.7)">
  </div>`;
const NEWSLETTER = `<div style="position:absolute;inset:0;display:flex;justify-content:center;background:#e7e9f0;overflow:hidden">
    <div style="width:760px;margin-top:70px;padding:56px 64px;background:#fff;border-radius:18px;color:#07080c;font-family:Georgia,serif">
      <div style="font:600 15px -apple-system,sans-serif;color:#4a5168;letter-spacing:.02em">YOUR NEWSLETTER · ISSUE 42</div>
      <div style="font-size:42px;line-height:1.15;margin:14px 0 18px">Should you get paid in SOL?</div>
      <p style="font-size:20px;line-height:1.6;color:#2e3446;margin:0 0 26px">Before you agree on a payout token for your next project, look at what it would have paid over the past year. This chart updates by itself.</p>
      <iframe src="${BASE}/embed?days=30&tokens=USDC,SOL,JUP,BONK&theme=light" width="632" height="420" style="border:0;border-radius:14px;box-shadow:0 0 0 1px #c9cdda"></iframe>
    </div>
  </div>`;
await goCard(SHARE_CARD);
await scene("7-share", [[8, () => goCard(NEWSLETTER)]]);

await go(`${BASE}/`);
await demo(`scroll('#escrow', '', 60, 10)`);
await scene("8-escrow", [
  [1.5, () => demo(`click('.escrow-milestone', 'Visual identity')`)],
  [4.5, () => demo(`click('.escrow-milestone', 'Guidelines')`)],
  [8.5, () => go(`${BASE}/agreements/new`)],
  [11, () => demo(`move('a.callout', 'Picking a payout token')`)],
  [14.5, () => demo(`move('.page-head h1')`)],
]);

await goCard(
  `<div style="position:absolute;inset:0;background:radial-gradient(circle at 75% 20%,rgba(139,99,255,.25),transparent 55%),radial-gradient(circle at 15% 90%,rgba(61,219,192,.14),transparent 60%),#07080c"></div>
   <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;text-align:center">
     <img src="${BASE}/brand/pact-logo-dark.svg" style="width:560px;margin:-60px 0 -40px;mix-blend-mode:lighten">
     <div style="font-size:54px;font-weight:600;letter-spacing:-.02em">Know what you'll really be paid,<br>before you sign.</div>
     <div style="font-size:30px;color:#a3a9bd;font-family:ui-monospace,Menlo,monospace">github.com/paul1029-ife/pact</div>
     <div style="font-size:22px;color:#828aa3">Data provided by CoinGecko · On-chain data by GeckoTerminal · Built on Solana</div>
   </div>`,
);
await scene("9-close");

await send("Page.stopScreencast");
await sleep(300);
ws.close();
chrome.kill();

/* ── Constant-frame-rate timeline for the encoder ─────────────────── */
frames.sort((a, b) => a.t - b.t);
const timeline = [];
for (const m of marks) {
  const n = Math.round(m.seconds * FPS);
  for (let k = 0; k < n; k++) {
    const t = m.start + k / FPS;
    let pick = null;
    for (const f of frames) {
      if (f.t <= t) pick = f;
      else break;
    }
    pick ??= frames.find((f) => f.t >= m.start) ?? frames.at(-1);
    timeline.push(pick.file);
  }
}
writeFileSync(join(OUT, "timeline.json"), JSON.stringify({ fps: FPS, width: W, height: H, frames: timeline, scenes: marks }));
console.log(`${frames.length} frames captured → ${timeline.length} output frames (${(timeline.length / FPS).toFixed(1)}s)`);
process.exit(0);
