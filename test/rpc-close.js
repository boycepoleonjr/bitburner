// Regression: when the rpc bridge or the game socket closes, calls still waiting on it fail at once
// (they used to wait out their 130 s / 30 s timeout; a watchdog ping caught this way froze the watchdog for 20 s,
// which made smoke.js's watchdog check flaky). A call on a newer socket is not failed by an older socket closing.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import WebSocket from "ws";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 13527, TMP = fs.mkdtempSync(path.join(os.tmpdir(), "bbclose-"));
const { BB_URL, BB_TOKEN_VIA_PROXY, ...callerEnv } = process.env;
const env = { ...callerEnv, NODE_ENV: "test", BB_TOKEN: "closetoken", BB_PORT: String(PORT), BB_BACKUP_MIN: "0",
  BB_BACKUP_DIR: path.join(TMP, "backups"), BB_STATE_DIR: path.join(TMP, "state"), BB_WATCHDOG_MIN: "0" };
const srv = spawn("node", ["server/index.js"], { env, stdio: "inherit" });
const files = {};
const api = async (route, body) => {
  const t0 = Date.now();
  const r = await fetch(`http://127.0.0.1:${PORT}${route}`, { method: "POST", headers: { authorization: "Bearer closetoken", "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) }).catch((e) => ({ status: 0, json: async () => ({ error: String(e.message) }) }));
  return { status: r.status, json: await r.json(), ms: Date.now() - t0 };
};
const open = (url) => new Promise((res, rej) => { const ws = new WebSocket(url); ws.once("open", () => res(ws)); ws.once("error", rej); });
// game mock: answers the connect handshake, never answers "getSaveFile"
const gameMock = async () => { const g = await open(`ws://127.0.0.1:${PORT}/`);
  g.on("message", (d) => { const m = JSON.parse(d); if (m.method === "getSaveFile") return;
    if (m.method === "pushFile") files[m.params.filename] = m.params.content;
    g.send(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: m.method === "getFileNames" ? Object.keys(files) : "OK" })); });
  return g; };
// rpc mock: answers everything except "eval" with code "hang"
const rpcMock = async () => { const cfg = JSON.parse(files["agent/rpc-config.txt"]);
  const r = await open(`ws://127.0.0.1:${cfg.port}/rpc?token=${cfg.token}`);
  r.on("message", (d) => { const m = JSON.parse(d); if (m.op === "eval" && m.code === "hang") return; r.send(JSON.stringify({ id: m.id, ok: true, value: "v" })); });
  return r; };

const checks = {};
try {
  await sleep(600);
  let game = await gameMock(); await sleep(400);
  let rpc = await rpcMock(); await sleep(200);

  // rpc bridge closes while a call waits: the call fails within a few seconds, not at 130 s
  const hung = api("/api/eval", { code: "hang" }); await sleep(300); rpc.close();
  const r1 = await hung;
  checks.rpcCloseFailsFast = r1.status === 500 && /agent\/rpc\.js disconnected/.test(r1.json.error) && r1.ms < 5000;

  // a call on a new rpc socket is not failed when the old socket's close arrives late
  const rpcOld = await rpcMock(); rpc = await rpcMock(); await sleep(200); // rpc is now the live socket
  const hung2 = api("/api/eval", { code: "hang" }); await sleep(300); rpcOld.close(); await sleep(500);
  const settled = await Promise.race([hung2.then(() => "settled"), sleep(300).then(() => "waiting")]);
  checks.oldSocketCloseSparesNewCalls = settled === "waiting";
  rpc.close(); const r2 = await hung2;
  checks.newSocketCloseFailsItsCalls = /agent\/rpc\.js disconnected/.test(r2.json.error || "") && r2.ms < 5000;

  // game socket closes while a Remote API call waits: fails fast, not at 30 s
  const hung3 = api("/api/remote", { method: "getSaveFile" }); await sleep(300); game.close();
  const r3 = await hung3;
  checks.gameCloseFailsFast = r3.status === 500 && /game disconnected/.test(r3.json.error) && r3.ms < 5000;

  // a normal call still succeeds after reconnecting
  game = await gameMock(); await sleep(400); rpc = await rpcMock(); await sleep(200);
  const r4 = await api("/api/eval", { code: "ok" });
  checks.normalCallAfterReconnect = r4.status === 200 && r4.json.value === "v";
  rpc.close(); game.close();
} finally { srv.kill(); }
console.log(JSON.stringify(checks, null, 1));
const ok = Object.keys(checks).length === 5 && Object.values(checks).every(Boolean);
console.log(ok ? "RPC-CLOSE OK" : "RPC-CLOSE FAIL"); process.exitCode = ok ? 0 : 1;
