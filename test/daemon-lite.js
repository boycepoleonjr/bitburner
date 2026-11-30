// Bootstrap purchase ladder in game/agent/daemon-lite.js (ladderStep, workerSpendOk, hostRamFor): regression tests for
// the BN5 stalls (home RAM never bought once pserv-sing was blocked or a later item was "needed"; cash sunk into idle
// worker servers). The game file has no package.json type, so it is copied to a temp .mjs and imported; importing only
// defines functions (main is never called).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "game", "agent", "daemon-lite.js");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bbdl-"));
const tmp = path.join(dir, "daemon-lite.mjs");
fs.copyFileSync(src, tmp);
let mod;
try { mod = await import(pathToFileURL(tmp).href); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
const { ladderStep, workerSpendOk, hostRamFor, cloudModel, bestWorkerRam, trackStuck, orderStarved, spareXp, stallFlags, STUCK_MS } = mod;

let n = 0;
const t = (name, fn) => { try { fn(); } catch (e) { e.message = `[${name}] ${e.message}`; throw e; } n++; };
// the real ladder order: TOR, two cheap programs, pserv-sing upgrade, home RAM, the other programs, home cores
const ladder = (o = {}) => [
  { k: "tor", cost: 200e3, need: true },
  { k: "BruteSSH.exe", cost: 500e3, need: true },
  { k: "FTPCrack.exe", cost: 1.5e6, need: true },
  { k: "singRam", cost: 128 * 55000, need: true },
  { k: "homeRam", cost: 30e6, need: true },
  { k: "relaySMTP.exe", cost: 5e6, need: true },
  { k: "homeCores", cost: 1e9, need: true },
].map((it) => ({ ...it, ...(o[it.k] || {}) }));
const keys = (r) => r.picks.map((p) => p.k);

t("buys in priority order: the first affordable item is tried first", () => {
  const r = ladderStep(ladder(), 1e12);
  assert.deepEqual(keys(r), ["tor", "BruteSSH.exe", "FTPCrack.exe", "singRam", "homeRam", "relaySMTP.exe", "homeCores"]);
  assert.equal(r.goal, 0); assert.equal(r.hold, false);
});
const only = (o) => ladder({ tor: { need: false }, "BruteSSH.exe": { need: false }, "FTPCrack.exe": { need: false }, singRam: { need: false }, ...o });
t("saves for the first unaffordable item and holds when it is within 6x of cash", () => {
  const r = ladderStep(only({ "relaySMTP.exe": { cost: 8e6 } }), 9e6);
  assert.equal(r.saving, "homeRam"); assert.equal(r.goal, 30e6); assert.equal(r.hold, true);
  assert.deepEqual(keys(r), [], "8m is affordable but > 25% of the 30m goal: the cash stays for home RAM");
});
t("BN5 regression: home RAM always 'needed' must not block cheap later items (<= 25% of the goal)", () => {
  const r = ladderStep(only({ "relaySMTP.exe": { cost: 5e6 } }), 6e6);
  assert.equal(r.saving, "homeRam");
  assert.deepEqual(keys(r), ["relaySMTP.exe"], "5m <= 25% of 30m");
});
t("blocked items (no TOR for programs, recent failure) are skipped, never become the goal", () => {
  const r = ladderStep(ladder({ tor: { need: false }, "BruteSSH.exe": { blocked: true }, "FTPCrack.exe": { blocked: true } }), 1e7);
  assert.deepEqual(keys(r).slice(0, 1), ["singRam"]);
  const r2 = ladderStep(ladder({ tor: { need: false }, "BruteSSH.exe": { blocked: true, cost: 9e99 } }), 1e3);
  assert.notEqual(r2.saving, "BruteSSH.exe");
});
t("nothing needed: no goal, no hold", () => {
  const r = ladderStep(ladder(Object.fromEntries(ladder().map((x) => [x.k, { need: false }]))), 1e3);
  assert.deepEqual(keys(r), []); assert.equal(r.goal, 0); assert.equal(r.hold, false); assert.equal(r.saving, null);
});
t("a far-off goal (> 6x cash) does not hold: cash may go to workers meanwhile", () => {
  const r = ladderStep(only({}), 1e6);
  assert.equal(r.saving, "homeRam"); assert.equal(r.hold, false);
});
t("workerSpendOk: never while saving, without pserv-sing, when broke, or when workers are idle", () => {
  const ok = { hold: false, singHost: true, money: 1e7, util: 0.9 };
  assert.equal(workerSpendOk(ok), true);
  assert.equal(workerSpendOk({ ...ok, hold: true }), false);
  assert.equal(workerSpendOk({ ...ok, singHost: false }), false);
  assert.equal(workerSpendOk({ ...ok, money: 5e5 }), false);
  assert.equal(workerSpendOk({ ...ok, util: 0.5 }), false, "BN5: idle workers, more RAM earns nothing");
});
t("hostRamFor: smallest power of two that fits, scales with the SF4 Singularity multiplier", () => {
  assert.equal(hostRamFor([49.6, 10, 3]), 64);   // SF4.1 (16x): sl-ram/sl-info ~49.6GB -> the old hard-coded 64GB
  assert.equal(hostRamFor([12.4, 3]), 16);       // SF4.2 (4x)
  assert.equal(hostRamFor([3.1, 1.6]), 8);       // SF4.3 (1x): floor of 8GB
  assert.equal(hostRamFor([300, 49.6]), 512);    // SF4.1 sl-work/sl-backdoor -> the old hard-coded 512GB
  assert.equal(hostRamFor([75, 12]), 128);       // SF4.2: 4x smaller host than before
  assert.equal(hostRamFor([64]), 64);            // exact power of two fits
  assert.equal(hostRamFor([NaN, 20]), 32);
});
// the game's price: ram * 55000 * CloudServerCost * softcap^(log2(ram) - 6) above 64GB (bitburner-src v3)
const gamePrices = (mult = 1, softcap = 1, max = 1048576) => { const c = {}; for (let r = 8; r <= max; r *= 2) c[r] = r * 55000 * mult * (r > 64 ? softcap ** (Math.log2(r) - 6) : 1); return c; };
t("cloudModel: without a quote, the base game's $55k/GB and 25 servers", () => {
  const m = cloudModel(null);
  assert.equal(m.limit, 25); assert.equal(m.costOf(64), 64 * 55000);
  assert.equal(cloudModel({ ok: false }).limit, 25);
});
t("cloudModel: a quote sets this BitNode's limit and real prices (BN9: none, BN10: 15 at 5x)", () => {
  const bn9 = cloudModel({ ok: true, limit: 0, costs: gamePrices() });
  assert.equal(bn9.limit, 0);
  const bn10 = cloudModel({ ok: true, limit: 15, costs: gamePrices(5) });
  assert.equal(bn10.limit, 15); assert.equal(bn10.costOf(64), 5 * 64 * 55000);
  assert.equal(bn10.costOf(3), 3 * 55000, "a size the quote lacks falls back to the flat price");
});
t("bestWorkerRam: biggest affordable size; softcapped prices buy smaller servers than the flat $/GB guessed", () => {
  const flat = cloudModel(null).costOf, soft = cloudModel({ ok: true, limit: 25, costs: gamePrices(1, 1.7) }).costOf;
  const budget = 1024 * 55000;
  assert.equal(bestWorkerRam(flat, budget), 1024);
  assert.ok(bestWorkerRam(soft, budget) < 1024, "the old flat estimate overshot under a softcap");
  assert.ok(soft(bestWorkerRam(soft, budget)) <= budget);
  assert.equal(bestWorkerRam(flat, 100), 0, "nothing affordable");
  assert.equal(bestWorkerRam(flat, 1e30), 1048576, "capped at 1PB");
});
// ---- bootstrap stall (docs/specs/bootstrap-stall.md) ----
const H = 3600e3;
t("trackStuck: under 10% for > 1h is stuck; just under the hour is not; recovery or no data clears it", () => {
  let r = trackStuck({}, { a: 0.05, b: 0.5 }, 1000);
  assert.deepEqual(r.stuck, []); assert.deepEqual(Object.keys(r.since), ["a"]);
  r = trackStuck(r.since, { a: 0.05, b: 0.5 }, 1000 + STUCK_MS); assert.deepEqual(r.stuck, [], "exactly 1h is not yet > 1h");
  r = trackStuck(r.since, { a: 0.05, b: 0.5 }, 1001 + STUCK_MS); assert.deepEqual(r.stuck, ["a"]);
  r = trackStuck(r.since, { a: 0.1, b: 0.5 }, 2e7); assert.deepEqual(r.stuck, []); assert.deepEqual(r.since, {}, "10% = recovered");
  assert.deepEqual(trackStuck({}, {}, 5).stuck, [], "empty");
  assert.deepEqual(trackStuck({}, { a: NaN }, 5).since, {}, "NaN ratio is not counted");
});
t("orderStarved: funded first only when starved with a stuck target; otherwise unchanged", () => {
  const rk = ["s", "x", "y"];
  assert.deepEqual(orderStarved(rk, ["s"], true), ["x", "y", "s"]);
  assert.deepEqual(orderStarved(rk, ["s"], false), rk, "not starved");
  assert.deepEqual(orderStarved(rk, [], true), rk, "nothing stuck");
  assert.deepEqual(orderStarved(["s"], ["s"], true), ["s"], "all stuck: still served");
});
t("spareXp: 25% normally; all that is left when escaping; never negative-capped above cap", () => {
  assert.equal(spareXp({ cap: 100, all0: 100, used: 0, escaping: false }), 25);
  assert.equal(spareXp({ cap: 100, all0: 100, used: 10, escaping: false }), 15);
  assert.equal(spareXp({ cap: 30, all0: 100, used: 0, escaping: true }), 30);
  assert.equal(spareXp({ cap: 0, all0: 100, used: 0, escaping: true }), 0);
  assert.ok(spareXp({ cap: 10, all0: 40, used: 20, escaping: false }) < 1, "already over the share");
});
const mk = (hoursBack, step, f) => { const now = 100 * H, a = []; for (let t = now - hoursBack * H; t <= now; t += step) a.push({ t, ...f((t - (now - hoursBack * H)) / H) }); return { a, now }; };
t("stallFlags: < 5 levels in 3h -> hack flag (2.5/h, the BN11 rate, is just over the line)", () => {
  const { a, now } = mk(3.5, 300e3, (h) => ({ hack: 190 - 2 + Math.floor(h * 2.5), money: 1e4 }));
  const r = stallFlags(a, 0, now); assert.ok(r.hackGain3h >= 5 && r.hackGain3h <= 8, "2.5/h x 3h is about 7: above the line"); assert.deepEqual(r.flags, []);
  const slow = mk(3.5, 300e3, (h) => ({ hack: 190 + Math.floor(h), money: 1e4 }));
  const s = stallFlags(slow.a, 0, slow.now); assert.ok(s.hackGain3h < 5); assert.match(s.flags[0], /hack \+\d in 3h/);
});
t("stallFlags: healthy hack growth, or less than 3h of history, raises no hack flag", () => {
  const ok = mk(3.5, 300e3, (h) => ({ hack: 100 + Math.floor(h * 20), money: 1e4 }));
  assert.deepEqual(stallFlags(ok.a, 0, ok.now).flags, []);
  const young = mk(2, 300e3, () => ({ hack: 100, money: 1e4 }));
  assert.equal(stallFlags(young.a, 0, young.now).hackGain3h, null); assert.deepEqual(stallFlags(young.a, 0, young.now).flags, []);
  assert.deepEqual(stallFlags([], 5e5, 1), { flags: [], hackGain3h: null, etaH: null }, "no samples");
});
t("stallFlags: purchase > 6h away at the last hour's income flags; near, affordable, or too little data does not", () => {
  const inc = (perH) => mk(1, 300e3, (h) => ({ hack: 100 + h * 50, money: 1e3 + h * perH }));
  const slow = inc(15e3), n = stallFlags(slow.a, 500e3, slow.now);
  assert.ok(n.etaH > 6 && n.etaH < 40); assert.ok(n.flags.some((f) => /next purchase/.test(f)));
  const fast = inc(1e6); assert.ok(!stallFlags(fast.a, 500e3, fast.now).flags.length, "~0.5h away");
  assert.equal(stallFlags(slow.a, 1e3, slow.now).etaH, 0, "already affordable");
  const flat = mk(1, 300e3, () => ({ hack: 100, money: 1e3 })); assert.equal(stallFlags(flat.a, 5e5, flat.now).etaH, Infinity, "no income");
  assert.equal(stallFlags(flat.a, 0, flat.now).etaH, null, "no goal");
  const short = mk(0.2, 300e3, (h) => ({ hack: 100, money: 1e3 + h })); assert.equal(stallFlags(short.a, 5e5, short.now).etaH, null, "under 30 min of data");
  const spent = mk(1, 300e3, (h) => ({ hack: 100 + h * 50, money: h < 0.5 ? 1e3 + h * 1e6 : 1e3 })); assert.ok(stallFlags(spent.a, 5e5, spent.now).etaH < 6, "spending is not negative income");
});
t("checkin-lib turns daemon-lite flags into attention", () => {
  const lib = fs.readFileSync(path.join(path.dirname(src), "checkin-lib.txt"), "utf8");
  assert.match(lib, /out\.boot && out\.boot\.flags\)[^\n]*out\.attention\.push\(f\)/);
});
t("daemon-lite stays import-free", () => assert.doesNotMatch(fs.readFileSync(src, "utf8"), /^import /m));
console.log(`DAEMON-LITE OK (${n})`);
