# 2026-11-30 bootstrap stall (BN11)
Spec: docs/specs/bootstrap-stall.md. Changed game/agent/daemon-lite.js (stuck-target ordering, XP spare, stall flags),
game/agent/checkin-lib.txt (flags -> attention), test/daemon-lite.js. Cause unconfirmed (BN11 multipliers possible).
Owner after merge: `bb push agent/daemon-lite.js agent/checkin-lib.txt`, restart daemon-lite. Not pushed by the agent.
Next: after ~3 h watch status `flags` and `dbg.stuck`; confirm whether BN11 growth/money multipliers explain the stall.
