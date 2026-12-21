// rejectPendingFor: a closed socket's outstanding calls fail at once; calls on other sockets are untouched.
import assert from "node:assert/strict";
import { rejectPendingFor } from "../server/pending.js";

const entry = (sock) => {
  const e = { sock, timer: setTimeout(() => { e.timedOut = true; }, 60000) };
  e.promise = new Promise((res, rej) => { e.res = res; e.rej = rej; });
  e.promise.catch(() => {});
  return e;
};
const ok = (name) => console.log("ok  ", name);

// empty map: nothing to do
assert.equal(rejectPendingFor(new Map(), {}, "x"), 0); ok("empty map");

// only the closed socket's calls are rejected, with a disconnect error, and their timers are cleared
const a = {}, b = {};
const m = new Map([[1, entry(a)], [2, entry(b)], [3, entry(a)]]);
const [e1, e2, e3] = [m.get(1), m.get(2), m.get(3)];
assert.equal(rejectPendingFor(m, a, "agent/rpc.js"), 2); ok("rejects only the closed socket's calls");
assert.deepEqual([...m.keys()], [2]); ok("rejected calls leave the map");
await assert.rejects(e1.promise, /agent\/rpc\.js disconnected/);
await assert.rejects(e3.promise, /agent\/rpc\.js disconnected/); ok("rejected with a disconnect error");
assert.equal(e1.timer._destroyed, true); assert.equal(e3.timer._destroyed, true); ok("timers cleared");
assert.equal(e2.timer._destroyed, false); ok("other socket's timer kept");

// a socket with no calls (e.g. a stale socket after a reconnect) rejects nothing
assert.equal(rejectPendingFor(m, {}, "game"), 0); assert.equal(m.size, 1); ok("unknown socket rejects nothing");
clearTimeout(e2.timer);
console.log("pending: all ok");
