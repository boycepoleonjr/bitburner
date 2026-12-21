// A closed socket never answers, so its outstanding calls are failed at once instead of at their timeout
// (30 s for the game's Remote API, up to 130 s for agent/rpc.js). Without this, a watchdog ping that is in flight
// when the bridge drops holds the watchdog tick for its full 20 s ping timeout.
// map: id -> { res, rej, timer, sock }. Only calls sent on `sock` are failed, so a reconnect is unaffected.
export function rejectPendingFor(map, sock, what) {
  let n = 0;
  for (const [id, p] of map) {
    if (p.sock !== sock) continue;
    map.delete(id); clearTimeout(p.timer); p.rej(new Error(`${what} disconnected`)); n++;
  }
  return n;
}
