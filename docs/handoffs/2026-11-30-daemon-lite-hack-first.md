# 2026-11-30 daemon-lite hack-before-grow
Spec: docs/specs/daemon-lite-hack-first.md. Changed game/agent/daemon-lite.js (pure `planTarget`, launch order weaken, hack, grow in
every mode) and test/daemon-lite.js (live numbers 229 threads, grow 211 / hack 0). Ledger F-012 (in-progress).
Found while rolling out #71/#69: after FTPCrack the bootstrap crossed 200 threads, left the starved branch, and grow ate every thread
(money flat at $11,390 for 26 min). Not pushed by the agent: after merge and deploy the owner runs `bb push agent/daemon-lite.js` and
restarts daemon-lite. Next: re-check hack level and money about 2 h after the 2026-11-30 17:15Z restart (owner asked); verify after the
fix that status shows a full target with H > 0 and money rising, then close F-012.

## Rollout 2026-11-30 (owner-approved) and lessons
- Result: pushed 19:42Z, drift 0 at 8e52e64. Money $11.9k -> $1.48M (+10 min, singRam bought) -> $5.76M (+25 min), script income about $4.8k/s,
  stall flag cleared. Hack level stayed 219: expected, hack XP comes only from weaken and grow threads at 229 threads. F-012 closed.
- **After a Railway deploy, wait for `GET /healthz` to show `game:true` before `bb push`.** The deploy restarts the container and the game
  page; for several minutes `game` was false (rpc true), so the first `bb push` failed with "game not connected (enable Remote API...)".
  A daemon-lite restart done after a failed push runs the OLD file. Order: deploy done and sha matches -> healthz `game:true` and `rpc:true`
  -> `bb push` (check `pushed` lists the file) -> `GET /api/drift` shows no differing files -> restart the script -> `bb note`.
- The game page restarted at about 19:30Z with the deploy (PIDs reset), so a snapshot taken right after a deploy may still show the old
  workers' threads for up to 85 s (grow time) after a restart; read the plan again a minute later.

