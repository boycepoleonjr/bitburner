# 2026-11-30 daemon-lite hack-before-grow
Spec: docs/specs/daemon-lite-hack-first.md. Changed game/agent/daemon-lite.js (pure `planTarget`, launch order weaken, hack, grow in
every mode) and test/daemon-lite.js (live numbers 229 threads, grow 211 / hack 0). Ledger F-012 (in-progress).
Found while rolling out #71/#69: after FTPCrack the bootstrap crossed 200 threads, left the starved branch, and grow ate every thread
(money flat at $11,390 for 26 min). Not pushed by the agent: after merge and deploy the owner runs `bb push agent/daemon-lite.js` and
restarts daemon-lite. Next: re-check hack level and money about 2 h after the 2026-11-30 17:15Z restart (owner asked); verify after the
fix that status shows a full target with H > 0 and money rising, then close F-012.
