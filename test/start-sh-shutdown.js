// Guard: deploy/start.sh runs as PID 1 and must stop Chromium cleanly on SIGTERM (Railway's stop signal), kill it
// only after the grace period, and still exit non-zero when a core process dies. Runs the real script against stub binaries.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const SCRIPT = path.resolve("deploy/start.sh");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function setup({ chromium, node = "exec sleep 300" }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "startsh-"));
  const bin = path.join(tmp, "bin"), data = path.join(tmp, "data");
  fs.mkdirSync(bin);
  const stub = (name, body) => { fs.writeFileSync(path.join(bin, name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 }); };
  for (const n of ["Xvfb", "x11vnc", "websockify"]) stub(n, "exec sleep 300");
  stub("caddy", 'if [ "$1" = hash-password ]; then echo hash; else exec sleep 300; fi');
  stub("node", node);
  stub("chromium", chromium.replaceAll("DATA", data));
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, BB_TOKEN: "t", BB_CDP_PORT: "9222", GUI_PASSWORD: "p", BB_DATA_DIR: data, BB_APP_DIR: path.resolve("."), BB_SHUTDOWN_GRACE: "2" };
  return { tmp, data, env };
}
const run = (env) => {
  const p = spawn("bash", [SCRIPT], { env, stdio: "ignore" });
  const done = new Promise((r) => p.on("exit", (code, signal) => r({ code, signal })));
  return { p, done };
};
async function waitFor(file, ms = 8000) { const end = Date.now() + ms; while (Date.now() < end) { if (fs.existsSync(file)) return true; await sleep(50); } return false; }
const alive = (dir) => spawnSync("pgrep", ["-f", "--", `--user-data-dir=${dir}/chrome`]).status === 0;

// Chromium stub: records start, and on TERM flushes (after a short delay) then exits, like a clean shutdown.
const CLEAN = 'echo started >> DATA/started; trap \'sleep 0.3; echo flushed > DATA/flushed; exit 0\' TERM; sleep 300 & wait $!; wait $!';
// A Chromium that ignores TERM, to prove the grace period ends in a kill.
const STUBBORN = 'echo started >> DATA/started; trap \'\' TERM; while true; do sleep 1; done';

const tests = [
  ["SIGTERM lets Chromium flush and exits 0 without restarting it", async () => {
    const { data, env } = setup({ chromium: CLEAN });
    const { p, done } = run(env);
    assert.ok(await waitFor(path.join(data, "started")), "chromium stub started");
    p.kill("SIGTERM");
    const r = await done;
    assert.equal(r.code, 0);
    assert.ok(fs.existsSync(path.join(data, "flushed")), "chromium got SIGTERM and finished its flush");
    await sleep(3500); // longer than the 3s restart delay: the loop must be gone
    assert.equal(fs.readFileSync(path.join(data, "started"), "utf8").trim().split("\n").length, 1, "chromium was not restarted");
    assert.equal(alive(path.dirname(data)), false, "no chromium left");
  }],
  ["a Chromium that ignores SIGTERM is killed after the grace period", async () => {
    const { data, env } = setup({ chromium: STUBBORN });
    const { p, done } = run(env);
    assert.ok(await waitFor(path.join(data, "started")));
    const t0 = Date.now();
    p.kill("SIGTERM");
    const r = await done;
    assert.equal(r.code, 0);
    assert.ok(Date.now() - t0 >= 1500, "waited about the grace period before killing");
    assert.equal(alive(path.dirname(data)), false, "stubborn chromium was killed");
  }],
  ["SIGINT is handled the same way", async () => {
    const { data, env } = setup({ chromium: CLEAN });
    const { p, done } = run(env);
    assert.ok(await waitFor(path.join(data, "started")));
    p.kill("SIGINT");
    assert.equal((await done).code, 0);
    assert.ok(fs.existsSync(path.join(data, "flushed")));
  }],
  ["a core process dying still stops the container with exit 1", async () => {
    const { data, env } = setup({ chromium: CLEAN, node: "exit 0" });
    const { done } = run(env);
    const r = await Promise.race([done, sleep(10000).then(() => "timeout")]);
    assert.notEqual(r, "timeout", "script exited");
    assert.equal(r.code, 1);
    await sleep(500);
    assert.equal(alive(path.dirname(data)), false, "the other children were taken down too");
  }],
  ["missing BB_TOKEN or GUI_PASSWORD is refused up front", async () => {
    const { env } = setup({ chromium: "exit 0" });
    delete env.BB_TOKEN;
    const r = spawnSync("bash", [SCRIPT], { env, encoding: "utf8" });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /BB_TOKEN/);
  }],
];

let failed = 0;
for (const [name, fn] of tests) {
  try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, "\n", e.message); }
}
process.exit(failed ? 1 : 0);
